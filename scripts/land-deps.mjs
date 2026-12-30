import { commitsOf, gh, merge, readPullRequest } from './github.mjs';
import { decideUpdate } from './land-rules.mjs';

const dryRun = !process.env.GITHUB_ACTIONS || process.argv.includes('--check');
const runChecks = (ref) => ['ci.yml', 'gates.yml'].forEach((file) => gh('workflow', 'run', file, '--ref', ref));

function update(number, { headRefOid }) {
  gh('api', '-X', 'PUT', `repos/{owner}/{repo}/pulls/${number}/update-branch`, '-f', `expected_head_sha=${headRefOid}`);
}

let failed = false;
const open = JSON.parse(gh('pr', 'list', '--author', 'app/dependabot', '--json', 'number,title'));
if (!open.length) console.log('Dependabot has nothing open.');
for (const { number, title } of open) {
  try {
    const request = readPullRequest(number, ['author']);
    const { action, refusals } = decideUpdate({ ...request, commits: commitsOf(number) });
    console.log(`#${number} ${title}: ${action}${refusals.map((reason) => `\n  - ${reason}`).join('')}`);
    if (dryRun || action === 'leave') continue;
    if (action === 'update') update(number, request.pr);
    if (action === 'test') runChecks(request.pr.headRefName);
    if (action === 'merge') {
      merge(number, request.pr);
      runChecks('main');
      break;
    }
  } catch (error) {
    failed = true;
    console.error(`#${number} ${title}: ${error.stderr || error.message}`);
  }
}
process.exitCode = failed ? 1 : 0;
