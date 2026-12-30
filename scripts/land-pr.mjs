import { readFileSync } from 'node:fs';
import { gh, merge, readPullRequest } from './github.mjs';
import { decide } from './land-rules.mjs';

const args = process.argv.slice(2);
const number = args.find((arg) => /^\d+$/.test(arg));
const dryRun = args.includes('--check');
const approvalAt = args.indexOf('--owner-approved');
const ownerApproved = approvalAt === -1 ? null : args[approvalAt + 1]?.trim();
if (!number || (approvalAt !== -1 && (!ownerApproved || ownerApproved.startsWith('--')))) {
  console.error('Usage: node scripts/land-pr.mjs <number> [--check] [--owner-approved "<the owner\'s own words>"]');
  process.exit(2);
}

const fileAt = (path, ref) => {
  try {
    return gh('api', '-H', 'Accept: application/vnd.github.raw', `repos/{owner}/{repo}/contents/${path}?ref=${ref}`);
  } catch (error) {
    if (String(error.stderr).includes('404')) return '';
    throw error;
  }
};

for (const name of ['land-pr.mjs', 'land-rules.mjs', 'github.mjs']) {
  const onMain = fileAt(`scripts/${name}`, 'main');
  if (onMain && onMain !== readFileSync(new URL(name, import.meta.url), 'utf8')) {
    console.error(`scripts/${name} here differs from main. Run this from an up-to-date checkout of main.`);
    process.exit(1);
  }
}

const request = readPullRequest(number, ['comments']);
const { pr } = request;
const refusals = decide({
  ...request,
  suppressionsBefore: fileAt('eslint-suppressions.json', 'main'),
  suppressionsAfter: fileAt('eslint-suppressions.json', pr.headRefOid),
  ownerApproved,
});

if (refusals.length) {
  console.error(`Not landing #${number}:\n${refusals.map((r) => `  - ${r}`).join('\n')}`);
  process.exit(1);
}
if (dryRun) {
  console.log(`#${number} is clear to land at ${pr.headRefOid}.`);
  process.exit(0);
}

if (ownerApproved) gh('pr', 'comment', number, '--body', `Gate change approved by the owner: "${ownerApproved}"`);
merge(number, pr);
