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

export function decide({ pr, files: changes, behindBy, mainChecks, suppressionsBefore, suppressionsAfter, ownerApproved }) {
  const refusals = [];
  const files = changes.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));

  if (changes.length !== pr.changedFiles) {
    refusals.push(`GitHub listed ${changes.length} of its ${pr.changedFiles} files, so the rest went unchecked`);
  }
  if (pr.state !== 'OPEN') refusals.push(`the pull request is ${pr.state}`);
  if (pr.isDraft) refusals.push('it is a draft');
  if (pr.isCrossRepository) refusals.push('it comes from a fork');
  if (pr.baseRefName !== 'main') refusals.push(`its base is ${pr.baseRefName}, not main`);
  if (pr.mergeable !== 'MERGEABLE') refusals.push(`GitHub reports it as ${pr.mergeable}`);
  if (behindBy > 0) refusals.push(`it is ${behindBy} commits behind main, so CI did not test what would land`);
  if (pr.headRefName.startsWith('release-please--') || files.some((f) => RELEASE_PATHS.some((p) => p.test(f)))) {
    refusals.push('it is a release, which only the owner merges, by hand');
  }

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

  // Landing on a red main hides which change broke it. Approval does not lift this, so a yes to a
  // gate change cannot wave through a broken main unnoticed.
  for (const name of REQUIRED_CHECKS) {
    const results = mainChecks.filter((c) => c.name === name).map((c) => c.conclusion ?? c.status);
    const bad = results.find((result) => result !== 'success');
    if (!results.length) refusals.push(`main is not green: "${name}" has not run on its latest commit`);
    else if (bad) refusals.push(`main is not green: "${name}" is ${bad}`);
  }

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
