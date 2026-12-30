export const REQUIRED_CHECKS = [
  'build (macos-latest)',
  'build (windows-latest)',
  'build (ubuntu-22.04)',
  'gates',
  'native-smoke',
];

const OWNER_PATHS = [
  /^\.github\//,
  /^\.claude\/(settings\.json|hooks\/|agents\/|skills\/)/,
  /^scripts\/land-/,
  /^eslint\.config\.js$/,
  /^src-tauri\/(capabilities\/|entitlements|Info\.plist|tauri\..*json)/,
];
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

export function latestVerdict(comments, head) {
  return comments
    .filter((c) => c.authorAssociation === 'OWNER')
    .map((c) => c.body.match(/^VERDICT: (PASS|FAIL)\r?\nHead: ([0-9a-f]{40})/))
    .filter((m) => m && m[2] === head)
    .at(-1)?.[1];
}

export function decide({ pr, behindBy, suppressionsBefore, suppressionsAfter, ownerApproved }) {
  const refusals = [];
  const files = pr.files.map((f) => f.path);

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

  const verdict = latestVerdict(pr.comments, pr.headRefOid);
  if (verdict !== 'PASS') {
    refusals.push(verdict ? 'the verifier said FAIL' : `no verdict covers ${pr.headRefOid.slice(0, 7)}`);
  }

  const gates = files.filter((f) => OWNER_PATHS.some((p) => p.test(f)));
  gates.push(...loosened(suppressionsBefore, suppressionsAfter).map((key) => `a new exception: ${key}`));
  if (gates.length && !ownerApproved) {
    refusals.push(`it changes the gates themselves and needs the owner's yes:\n    ${gates.join('\n    ')}`);
  }
  return refusals;
}
