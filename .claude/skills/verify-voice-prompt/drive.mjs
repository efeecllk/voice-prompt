import { readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { ROOT, startApp } from './app.mjs';

let finished = false;
process.on('exit', () => {
  if (finished) return;
  console.error('FAIL  the run ended before every journey did');
  process.exitCode = 1;
});

const journeys = {};
for (const file of readdirSync(new URL('journeys/', import.meta.url)).sort()) {
  journeys[basename(file, '.mjs')] = (await import(`./journeys/${file}`)).default;
}

const wanted = process.argv.slice(2);
if (wanted.includes('--list')) {
  for (const [name, { feature }] of Object.entries(journeys)) console.log(`${name}  (${feature})`);
  finished = true;
  process.exit(0);
}
const missing = wanted.filter((name) => !(name in journeys));
if (missing.length) {
  console.error(`No such journey: ${missing.join(', ')}. See --list.`);
  process.exit(2);
}

const evidence = join(ROOT, '.verify', new Date().toISOString().replace(/[:.]/g, '-'));
const app = await startApp(evidence);
let failed = 0;

async function runJourney(name) {
  const problems = [];
  let session;
  try {
    session = await app.open(name, journeys[name].options);
    await journeys[name].run(session);
  } catch (error) {
    problems.push(error.message);
    await session?.shot('failure').catch(() => {});
  }
  if (session) problems.push(...(await session.finish()));
  if (problems.length) failed++;
  console.log(`${problems.length ? 'FAIL' : 'PASS'}  ${name}`);
  for (const problem of problems) console.log(`      ${problem.replaceAll('\n', '\n      ')}`);
}

try {
  const queue = wanted.length ? [...wanted] : Object.keys(journeys);
  const worker = async () => {
    while (queue.length) await runJourney(queue.shift());
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
} finally {
  await app.close();
}
console.log(`\n${failed ? `${failed} failed` : 'All passed'} on ${app.engine}. Evidence: ${evidence}`);
finished = true;
process.exit(failed ? 1 : 0);
