import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cancelledRuns, decide, decideUpdate, onlyLackedARunner, REQUIRED_CHECKS } from './land-rules.mjs';

const HEAD = 'a'.repeat(40);
const verdict = (word, head = HEAD, authorAssociation = 'OWNER') => ({
  authorAssociation,
  body: `VERDICT: ${word}\nHead: ${head}\n\nDetails`,
});
const good = (changes = {}) => ({
  state: 'OPEN',
  isDraft: false,
  isCrossRepository: false,
  baseRefName: 'main',
  headRefName: 'fix/x',
  headRefOid: HEAD,
  mergeable: 'MERGEABLE',
  statusCheckRollup: REQUIRED_CHECKS.map((name) => ({ name, conclusion: 'SUCCESS' })),
  comments: [verdict('PASS')],
  changedFiles: 1,
  ...changes,
});
const mainChecks = REQUIRED_CHECKS.map((name) => ({ name, status: 'completed', conclusion: 'success' }));
const refusals = ({ files = [{ filename: 'src/stores/appStore.ts' }], ...changes }, rest = {}) =>
  decide({ pr: good({ changedFiles: files.length, ...changes }), files, behindBy: 0, mainChecks, ...rest });
const refuses = (changes, pattern, rest) => assert.match(refusals(changes, rest).join('\n'), pattern);

test('lands a green, verified pull request', () => assert.deepEqual(refusals({}), []));

test('needs a PASS from the owner account for this exact head', () => {
  refuses({ comments: [] }, /no verdict/);
  refuses({ comments: [verdict('PASS', 'b'.repeat(40))] }, /no verdict/);
  refuses({ comments: [verdict('PASS', HEAD, 'NONE')] }, /no verdict/);
  refuses({ comments: [verdict('PASS'), verdict('FAIL')] }, /said FAIL/);
  refuses({ comments: [verdict('PASS'), { authorAssociation: 'OWNER', body: '## **Verdict:** FAIL' }] }, /said FAIL/);
  assert.deepEqual(refusals({ comments: [verdict('FAIL'), verdict('PASS')] }), []);
});

test('needs every required check to have really passed', () => {
  const checks = good().statusCheckRollup;
  refuses({ statusCheckRollup: checks.slice(1) }, /has not run/);
  refuses({ statusCheckRollup: [{ ...checks[0], conclusion: 'SKIPPED' }, ...checks.slice(1)] }, /was skipped/);
  refuses({ statusCheckRollup: [{ ...checks[0], conclusion: '', status: 'IN_PROGRESS' }, ...checks.slice(1)] }, /IN_PROGRESS/);
  refuses({ statusCheckRollup: [...checks, { name: 'extra', conclusion: 'FAILURE' }] }, /"extra" is FAILURE/);
});

test('waits for main to be green, even with approval', () => {
  const macos = (change) => ({ mainChecks: [{ ...mainChecks[0], ...change }, ...mainChecks.slice(1)] });
  refuses({}, /main is not green: "build \(macos-latest\)" is cancelled/, macos({ conclusion: 'cancelled' }));
  refuses({}, /is failure/, { ...macos({ conclusion: 'failure' }), ownerApproved: 'yes' });
  refuses({}, /is skipped/, macos({ conclusion: 'skipped' }));
  refuses({}, /is in_progress/, macos({ status: 'in_progress', conclusion: null }));
  refuses({}, /has not run/, { mainChecks: mainChecks.slice(1) });
  refuses({}, /is failure/, { mainChecks: [{ ...mainChecks[0], conclusion: 'failure' }, ...mainChecks] });
  assert.deepEqual(refusals({}, { mainChecks: [...mainChecks, { name: 'publish', conclusion: 'failure' }] }), []);
});

test('a release upload cannot pass for a required check', () => {
  const build = readFileSync('.github/workflows/release.yml', 'utf8').match(/^  build:\n(?: {4}.*\n|\n)+/m)[0];
  assert.match(build, /^    name: release \(/m);
});

test('refuses drafts, forks, other bases, conflicts and stale branches', () => {
  refuses({ isDraft: true }, /draft/);
  refuses({ isCrossRepository: true }, /fork/);
  refuses({ baseRefName: 'dev' }, /not main/);
  refuses({ mergeable: 'CONFLICTING' }, /CONFLICTING/);
  refuses({}, /2 commits behind/, { behindBy: 2 });
});

test('never lands a release, even with approval', () => {
  refuses({ headRefName: 'release-please--branches--main' }, /only the owner/, { ownerApproved: 'yes' });
  refuses({ files: [{ filename: 'CHANGELOG.md' }] }, /only the owner/, { ownerApproved: 'yes' });
});

test('changing a gate needs the owner', () => {
  const files = [{ filename: '.github/workflows/ci.yml' }];
  refuses({ files }, /needs the owner/);
  assert.deepEqual(refusals({ files }, { ownerApproved: 'yes, merge it' }), []);
});

test('a gate cannot be reached through a script, a rename or an unlisted file', () => {
  for (const filename of ['package.json', 'postcss.config.js', 'vite.config.mts', 'src-tauri/build.rs', 'src-tauri/.cargo/config.toml', 'src/.npmrc']) {
    refuses({ files: [{ filename }] }, /needs the owner/);
  }
  refuses({ files: [{ filename: 'src/old.ts', previous_filename: '.github/workflows/gates.yml', status: 'renamed' }] }, /needs the owner/);
  refuses({ changedFiles: 101 }, /listed 1 of its 101/);
});

test('adding a journey is free, changing one is not', () => {
  const dir = '.claude/skills/verify-voice-prompt';
  assert.deepEqual(refusals({ files: [{ filename: `${dir}/journeys/new.mjs`, status: 'added' }] }), []);
  refuses({ files: [{ filename: `${dir}/journeys/old.mjs`, status: 'modified' }] }, /needs the owner/);
  refuses({ files: [{ filename: `${dir}/app.mjs`, status: 'modified' }] }, /needs the owner/);
});

test('the list of old lint violations can shrink but not grow', () => {
  const list = (count) => JSON.stringify({ 'src/App.tsx': { 'app/no-effect': { count } } });
  refuses({}, /new exception: app\/no-effect in src\/App.tsx/, { suppressionsBefore: list(1), suppressionsAfter: list(2) });
  assert.deepEqual(refusals({}, { suppressionsBefore: list(2), suppressionsAfter: list(1) }), []);
});

test('the hook blocks direct merges, asks before an approval, and ignores the rest', () => {
  const run = (command) => {
    const { status, stdout } = spawnSync('node', ['.claude/hooks/guard-merge.mjs'], {
      input: JSON.stringify({ tool_input: { command } }),
      encoding: 'utf8',
    });
    return status === 2 ? 'block' : stdout ? JSON.parse(stdout).hookSpecificOutput.permissionDecision : 'pass';
  };
  for (const command of [
    'gh pr merge 12 --merge',
    'cd x && gh pr merge 12',
    'GH_TOKEN=x gh pr merge 12',
    'gh -R a/b pr merge 12',
    'command gh pr "merge" 12',
    'gh api -X PUT repos/a/b/pulls/12/merge',
    "gh api graphql -f query='mutation { mergePullRequest(input: {}) { clientMutationId } }'",
    'gh api -X PATCH repos/a/b/git/refs/heads/main -f sha=x',
    'git push origin main',
    'git -C x push origin +main',
    'git push origin HEAD:main',
    'git push --force origin HEAD:refs/heads/main',
  ]) assert.equal(run(command), 'block', command);
  for (const command of [
    'node scripts/land-pr.mjs 12 --owner-approved "yes"',
    'node scripts/land-pr.mjs 12 \\\n  --owner-approved yes',
    'node scripts/land-pr.mjs 12 --owner-"approved" yes',
  ]) assert.equal(run(command), 'ask', command);
  for (const command of [
    'gh pr view 12',
    'git push -u origin fix/main-window',
    'node scripts/land-pr.mjs 12',
    'grep -rn "gh pr merge" .claude',
    'git commit -m "explain gh pr merge"',
  ]) assert.equal(run(command), 'pass', command);
});

const signed = (author, verified = true, committer = 'web-flow') => ({ sha: HEAD, author, committer, verified });
const update = ({ files = [{ filename: 'pnpm-lock.yaml' }, { filename: 'src-tauri/Cargo.lock' }], ...changes } = {}, rest = {}) =>
  decideUpdate({
    pr: good({ author: { login: 'app/dependabot' }, comments: [], changedFiles: files.length, ...changes }),
    files,
    commits: [signed('dependabot[bot]'), signed('github-actions[bot]')],
    behindBy: 0,
    mainChecks,
    headChecks: mainChecks,
    ...rest,
  });
const leaves = (changes, pattern, rest) => {
  const { action, refusals } = update(changes, rest);
  assert.equal(action, 'leave');
  assert.match(refusals.join('\n'), pattern);
};

test('a green Dependabot update lands without a verdict', () => assert.equal(update().action, 'merge'));

test('only Dependabot, and only its dependency files, land that way', () => {
  leaves({ author: { login: 'someone' } }, /not Dependabot/);
  for (const commits of [[signed('dependabot[bot]'), signed('someone')], [signed('dependabot[bot]', false)], [signed('dependabot[bot]', true, 'someone')], [signed(undefined)], []]) {
    leaves({}, /not every commit/, { commits });
  }
  for (const path of ['src/App.tsx', '.github/workflows/ci.yml', 'eslint-suppressions.json', 'package.json.mjs']) {
    leaves({ files: [{ filename: 'package.json' }, { filename: path }] }, /more than dependencies/);
  }
  leaves({ files: [{ filename: 'package.json', previous_filename: 'src/x.ts' }] }, /more than dependencies/);
  leaves({ changedFiles: 9 }, /went unchecked/);
  leaves({ isCrossRepository: true }, /fork/);
});

test('an update waits for its own checks and for main', () => {
  const [first, ...others] = mainChecks;
  leaves({}, /is FAILURE/, { headChecks: [{ ...first, conclusion: 'failure' }, ...others] });
  leaves({}, /is QUEUED/, { headChecks: [{ ...first, conclusion: null, status: 'queued' }, ...others] });
  leaves({}, /was skipped/, { headChecks: [{ ...first, conclusion: 'skipped' }, ...others] });
  leaves({}, /main is not green/, { mainChecks: mainChecks.slice(1) });
  leaves({}, /main is not green/, { mainChecks: mainChecks.slice(1), behindBy: 2 });
});

test('an update is brought up to date and tested again before it lands', () => {
  assert.equal(update({}, { behindBy: 1 }).action, 'update');
  assert.equal(update({}, { headChecks: [] }).action, 'test');
  assert.equal(update({ statusCheckRollup: [] }).action, 'merge', 'checks it started are missing from the pull request');
});

test('a check that never got a runner is started again', () => {
  const [first, ...others] = mainChecks.map((check) => ({ ...check, details_url: 'https://github.com/o/r/actions/runs/7/job/1' }));
  const headChecks = [{ ...first, conclusion: 'cancelled' }, ...others];
  assert.deepEqual(cancelledRuns(headChecks), ['7']);
  assert.deepEqual(cancelledRuns([first, ...others]), []);
  assert.deepEqual(cancelledRuns([{ ...headChecks[0], name: 'review' }]), [], 'nothing waits for it');
  assert.equal(update({}, { headChecks }).action, 'rerun');
  assert.equal(update({}, { headChecks, commits: [signed('someone')] }).action, 'leave');
});

test('nothing that ran gets a second try', () => {
  const passed = { conclusion: 'success', runner_id: 5 };
  const noRunner = { conclusion: 'cancelled', runner_id: 0 };
  assert.equal(onlyLackedARunner([passed, noRunner, { conclusion: 'skipped', runner_id: 0 }]), true);
  for (const [job, why] of [
    [{ conclusion: 'failure', runner_id: 6 }, 'a rerun takes the failed jobs along'],
    [{ conclusion: 'timed_out', runner_id: 6 }, 'it hung'],
    [{ conclusion: 'cancelled', runner_id: 6 }, 'GitHub calls a job that ran into its time limit cancelled'],
    [{ conclusion: null, runner_id: 6 }, 'the run is still going'],
  ]) assert.equal(onlyLackedARunner([passed, noRunner, job]), false, why);
  assert.equal(onlyLackedARunner([passed]), false);
});
