import { execFileSync } from 'node:child_process';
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
const suppressionsAt = (ref) => {
  try {
    return gh('api', '-H', 'Accept: application/vnd.github.raw', `repos/{owner}/{repo}/contents/eslint-suppressions.json?ref=${ref}`);
  } catch (error) {
    if (String(error.stderr).includes('404')) return '';
    throw error;
  }
};

const pr = view(
  'state,isDraft,isCrossRepository,baseRefName,headRefName,headRefOid,mergeable,statusCheckRollup,comments,files'
);
const compared = JSON.parse(gh('api', `repos/{owner}/{repo}/compare/main...${pr.headRefOid}`));
const refusals = decide({
  pr,
  behindBy: compared.behind_by,
  suppressionsBefore: suppressionsAt('main'),
  suppressionsAfter: suppressionsAt(pr.headRefOid),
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
