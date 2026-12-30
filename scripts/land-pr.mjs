import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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

const gh = (...a) => execFileSync('gh', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const view = (fields) => JSON.parse(gh('pr', 'view', number, '--json', fields));
const fileAt = (path, ref) => {
  try {
    return gh('api', '-H', 'Accept: application/vnd.github.raw', `repos/{owner}/{repo}/contents/${path}?ref=${ref}`);
  } catch (error) {
    if (String(error.stderr).includes('404')) return '';
    throw error;
  }
};

for (const name of ['land-pr.mjs', 'land-rules.mjs']) {
  const onMain = fileAt(`scripts/${name}`, 'main');
  if (onMain && onMain !== readFileSync(new URL(name, import.meta.url), 'utf8')) {
    console.error(`scripts/${name} here differs from main. Run this from an up-to-date checkout of main.`);
    process.exit(1);
  }
}

const pr = view(
  'state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid,mergeable,statusCheckRollup,comments,changedFiles'
);
const files = JSON.parse(gh('api', '--paginate', '--slurp', `repos/{owner}/{repo}/pulls/${number}/files?per_page=100`)).flat();
const compared = JSON.parse(gh('api', `repos/{owner}/{repo}/compare/main...${pr.headRefOid}`));
const mainChecks = JSON.parse(
  gh('api', '--paginate', '--slurp', `repos/{owner}/{repo}/commits/${compared.base_commit.sha}/check-runs?per_page=100`)
).flatMap((page) => page.check_runs);
const refusals = decide({
  pr,
  files,
  behindBy: compared.behind_by,
  mainChecks,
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
gh('pr', 'merge', number, '--merge', '--match-head-commit', pr.headRefOid);
const after = view('state,mergeCommit');
if (after.state !== 'MERGED') {
  console.error(`GitHub accepted the merge but #${number} is ${after.state}.`);
  process.exit(1);
}
gh('api', '-X', 'DELETE', `repos/{owner}/{repo}/git/refs/heads/${pr.headRefName}`);
console.log(`Landed #${number} as ${after.mergeCommit.oid}.`);
