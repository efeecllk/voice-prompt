export const REQUIRED_CHECKS = [
  'build (macos-latest)',
  'build (windows-latest)',
  'build (ubuntu-22.04)',
  'gates',
  'native-smoke',
];

// Everything else is a gate, or can change what a gate does, so it needs the owner.
const PRODUCT_PATHS = [
  /^src\/.+\.(ts|tsx|css)$/,
  /^src-tauri\/src\/.+\.rs$/,
  /^src-tauri\/engine\/.+\.swift$/,
  /^\.claude\/skills\/verify-voice-prompt\/features\/.+\.md$/,
  /^(README|CONTRIBUTING|SECURITY)\.md$/,
];
const JOURNEY = /^\.claude\/skills\/verify-voice-prompt\/journeys\/[\w-]+\.mjs$/;
const DEPENDENCY_PATHS = ['package.json', 'pnpm-lock.yaml', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock'];
const DEPENDENCY_AUTHORS = ['dependabot[bot]', 'github-actions[bot]'];
const RELEASE_PATHS = [/^CHANGELOG\.md$/, /^\.release-please-manifest\.json$/];

export function suppressionTotals(text) {
  const totals = {};
  for (const [file, rules] of Object.entries(JSON.parse(text || '{}'))) {
    for (const [rule, { count }] of Object.entries(rules)) totals[`${rule} in ${file}`] = count;
  }
  return totals;
}

function loosened(before, after) {
  const old = suppressionTotals(before);
  return Object.entries(suppressionTotals(after))
    .filter(([key, count]) => count > (old[key] ?? 0))
    .map(([key]) => key);
}

// PASS has to be exact. FAIL counts however it is written, because missing one would land a bad change.
export function latestVerdict(comments, head) {
  return comments
    .filter((c) => c.authorAssociation === 'OWNER')
    .map(({ body }) => {
      const pass = body.match(/^VERDICT: PASS\r?\nHead: ([0-9a-f]{40})/);
      if (pass) return pass[1] === head ? 'PASS' : null;
      return /verdict\W*fail/i.test(body) ? 'FAIL' : null;
    })
    .filter(Boolean)
    .at(-1);
}

const pathsOf = (changes) => changes.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));

function problemsWithTheRequest(pr, changes) {
  const refusals = [];
  const files = pathsOf(changes);

  if (changes.length !== pr.changedFiles) {
    refusals.push(`GitHub listed ${changes.length} of its ${pr.changedFiles} files, so the rest went unchecked`);
  }
  if (pr.state !== 'OPEN') refusals.push(`the pull request is ${pr.state}`);
  if (pr.isDraft) refusals.push('it is a draft');
  if (pr.isCrossRepository) refusals.push('it comes from a fork');
  if (pr.baseRefName !== 'main') refusals.push(`its base is ${pr.baseRefName}, not main`);
  if (pr.mergeable !== 'MERGEABLE') refusals.push(`GitHub reports it as ${pr.mergeable}`);
  if (pr.headRefName.startsWith('release-please--') || files.some((f) => RELEASE_PATHS.some((p) => p.test(f)))) {
    refusals.push('it is a release, which only the owner merges, by hand');
  }
  return refusals;
}

function problemsWithItsChecks(pr) {
  const refusals = [];
  const checks = new Map();
  for (const check of pr.statusCheckRollup) {
    const name = check.name ?? check.context;
    const result = check.conclusion || check.state || check.status;
    checks.set(name, result);
    if (!['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(result)) refusals.push(`check "${name}" is ${result}`);
  }
  for (const name of REQUIRED_CHECKS) {
    if (!checks.has(name)) refusals.push(`check "${name}" has not run`);
    else if (['SKIPPED', 'NEUTRAL'].includes(checks.get(name))) refusals.push(`check "${name}" was skipped`);
  }
  return refusals;
}

// Landing on a red main hides which change broke it. Approval does not lift this, so a yes to a
// gate change cannot wave through a broken main unnoticed.
function problemsWithMain(mainChecks) {
  const refusals = [];
  for (const name of REQUIRED_CHECKS) {
    const results = mainChecks.filter((c) => c.name === name).map((c) => c.conclusion ?? c.status);
    const bad = results.find((result) => result !== 'success');
    if (!results.length) refusals.push(`main is not green: "${name}" has not run on its latest commit`);
    else if (bad) refusals.push(`main is not green: "${name}" is ${bad}`);
  }
  return refusals;
}

export function decide({ pr, files: changes, behindBy, mainChecks, suppressionsBefore, suppressionsAfter, ownerApproved }) {
  const refusals = problemsWithTheRequest(pr, changes);
  if (behindBy > 0) refusals.push(`it is ${behindBy} commits behind main, so CI did not test what would land`);
  refusals.push(...problemsWithItsChecks(pr), ...problemsWithMain(mainChecks));

  const verdict = latestVerdict(pr.comments, pr.headRefOid);
  if (verdict !== 'PASS') {
    refusals.push(verdict ? 'the verifier said FAIL' : `no verdict covers ${pr.headRefOid.slice(0, 7)}`);
  }

  const isFree = ({ filename, previous_filename: old, status }) =>
    (status === 'added' && JOURNEY.test(filename)) ||
    [filename, old ?? filename].every((path) => PRODUCT_PATHS.some((p) => p.test(path)));
  const gates = changes
    .filter((change) => !isFree(change) && change.filename !== 'eslint-suppressions.json')
    .map((change) => change.filename);
  gates.push(...loosened(suppressionsBefore, suppressionsAfter).map((key) => `a new exception: ${key}`));
  if (gates.length && !ownerApproved) {
    refusals.push(`it touches more than the product and needs the owner's yes:\n    ${gates.join('\n    ')}`);
  }
  return refusals;
}

export function cancelledRuns(checks) {
  const cancelled = checks.filter((c) => REQUIRED_CHECKS.includes(c.name) && c.conclusion === 'cancelled');
  return [...new Set(cancelled.map((c) => c.details_url.match(/\/actions\/runs\/(\d+)\//)[1]))];
}

// GitHub cancels a job when no runner is free for it. That says nothing about the change, and nobody
// is there to start it again. Any job that did run keeps its result: a second try could hide a failure.
export function onlyLackedARunner(jobs) {
  const lacked = (job) => job.conclusion === 'cancelled' && !job.runner_id;
  return jobs.some(lacked) && jobs.every((job) => lacked(job) || ['success', 'skipped', 'neutral'].includes(job.conclusion));
}

// Dependabot's updates land without a verifier: nobody wrote the change, so the checks are all there
// is to judge. In return, nothing but the dependency files may differ.
export function decideUpdate({ pr, files: changes, commits, behindBy, mainChecks, headChecks }) {
  const refusals = [...problemsWithTheRequest(pr, changes), ...problemsWithMain(mainChecks)];
  if (pr.author.login !== 'app/dependabot') refusals.push(`it is by ${pr.author.login}, not Dependabot`);
  // Anyone can name a bot as the author and sign with a key of their own. Only GitHub signs as web-flow.
  const others = commits.filter(
    ({ author, committer, verified }) => !verified || committer !== 'web-flow' || !DEPENDENCY_AUTHORS.includes(author)
  );
  if (!commits.length || others.length) {
    refusals.push(`not every commit is a signed one by Dependabot: ${others.map(({ sha }) => sha.slice(0, 7)).join(', ')}`);
  }
  const extra = pathsOf(changes).filter((path) => !DEPENDENCY_PATHS.includes(path));
  if (extra.length) refusals.push(`it changes more than dependencies: ${extra.join(', ')}`);
  if (refusals.length) return { action: 'leave', refusals };

  if (behindBy > 0) return { action: 'update', refusals };
  // Not the pull request's own list: GitHub leaves out the checks that land-deps.mjs started
  const ran = headChecks.map((check) => check.name);
  if (REQUIRED_CHECKS.some((name) => !ran.includes(name))) return { action: 'test', refusals };
  if (cancelledRuns(headChecks).length) return { action: 'rerun', refusals };
  const statusCheckRollup = headChecks.map(({ name, status, conclusion }) => ({
    name,
    conclusion: (conclusion ?? status).toUpperCase(),
  }));
  refusals.push(...problemsWithItsChecks({ statusCheckRollup }));
  return { action: refusals.length ? 'leave' : 'merge', refusals };
}
