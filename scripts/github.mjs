import { execFileSync } from 'node:child_process';

export const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const checksOf = (sha) => all(`commits/${sha}/check-runs`).flatMap((page) => page.check_runs);
const all = (path) => JSON.parse(gh('api', '--paginate', '--slurp', `repos/{owner}/{repo}/${path}?per_page=100`)).flat();

export const jobsOf = (run) => all(`actions/runs/${run}/jobs`).flatMap((page) => page.jobs);

export function readPullRequest(number, extraFields = []) {
  const fields = [
    'state', 'isDraft', 'isCrossRepository', 'baseRefName', 'headRefName', 'headRefOid', 'mergeable',
    'statusCheckRollup', 'changedFiles', ...extraFields,
  ];
  const pr = JSON.parse(gh('pr', 'view', String(number), '--json', fields.join(',')));
  const compared = JSON.parse(gh('api', `repos/{owner}/{repo}/compare/main...${pr.headRefOid}`));
  return {
    pr,
    files: all(`pulls/${number}/files`),
    behindBy: compared.behind_by,
    mainChecks: checksOf(compared.base_commit.sha),
    headChecks: checksOf(pr.headRefOid),
  };
}

export const commitsOf = (number) =>
  all(`pulls/${number}/commits`).map(({ sha, author, committer, commit }) => ({
    sha,
    author: author?.login,
    committer: committer?.login,
    verified: commit.verification.verified,
  }));

export function merge(number, pr) {
  gh('pr', 'merge', String(number), '--merge', '--match-head-commit', pr.headRefOid);
  const after = JSON.parse(gh('pr', 'view', String(number), '--json', 'state,mergeCommit'));
  if (after.state !== 'MERGED') throw new Error(`GitHub accepted the merge but #${number} is ${after.state}.`);
  console.log(`Landed #${number} as ${after.mergeCommit.oid}.`);
  try {
    gh('api', '-X', 'DELETE', `repos/{owner}/{repo}/git/refs/heads/${pr.headRefName}`);
  } catch (error) {
    console.error(`Its branch ${pr.headRefName} is still there: ${error.stderr}`);
  }
}
