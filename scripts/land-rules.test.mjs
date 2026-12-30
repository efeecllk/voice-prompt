import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { decide, REQUIRED_CHECKS } from './land-rules.mjs';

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
  files: [{ path: 'src/stores/appStore.ts' }],
  ...changes,
});
const refusals = (changes, rest = {}) => decide({ pr: good(changes), behindBy: 0, ...rest });
const refuses = (changes, pattern, rest) => assert.match(refusals(changes, rest).join('\n'), pattern);

test('lands a green, verified pull request', () => assert.deepEqual(refusals({}), []));

test('needs a PASS from the owner account for this exact head', () => {
  refuses({ comments: [] }, /no verdict/);
  refuses({ comments: [verdict('PASS', 'b'.repeat(40))] }, /no verdict/);
  refuses({ comments: [verdict('PASS', HEAD, 'NONE')] }, /no verdict/);
  refuses({ comments: [verdict('PASS'), verdict('FAIL')] }, /said FAIL/);
  assert.deepEqual(refusals({ comments: [verdict('FAIL'), verdict('PASS')] }), []);
});

test('needs every required check to have really passed', () => {
  const checks = good().statusCheckRollup;
  refuses({ statusCheckRollup: checks.slice(1) }, /has not run/);
  refuses({ statusCheckRollup: [{ ...checks[0], conclusion: 'SKIPPED' }, ...checks.slice(1)] }, /was skipped/);
  refuses({ statusCheckRollup: [{ ...checks[0], conclusion: '', status: 'IN_PROGRESS' }, ...checks.slice(1)] }, /IN_PROGRESS/);
  refuses({ statusCheckRollup: [...checks, { name: 'extra', conclusion: 'FAILURE' }] }, /"extra" is FAILURE/);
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
  refuses({ files: [{ path: 'CHANGELOG.md' }] }, /only the owner/, { ownerApproved: 'yes' });
});

test('changing a gate needs the owner', () => {
  const files = [{ path: '.github/workflows/ci.yml' }];
  refuses({ files }, /needs the owner/);
  assert.deepEqual(refusals({ files }, { ownerApproved: 'yes, merge it' }), []);
});

test('the list of old lint violations can shrink but not grow', () => {
  const list = (count) => JSON.stringify({ 'src/App.tsx': { 'app/no-effect': { count } } });
  refuses({}, /new exception: app\/no-effect in src\/App.tsx/, { suppressionsBefore: list(1), suppressionsAfter: list(2) });
  assert.deepEqual(refusals({}, { suppressionsBefore: list(2), suppressionsAfter: list(1) }), []);
});

test('the hook blocks direct merges and leaves other commands alone', () => {
  const run = (command) =>
    spawnSync('node', ['.claude/hooks/guard-merge.mjs'], { input: JSON.stringify({ tool_input: { command } }) }).status;
  for (const command of [
    'gh pr merge 12 --merge',
    'cd x && gh pr merge 12',
    'GH_TOKEN=x gh pr merge 12',
    'gh api -X PUT repos/a/b/pulls/12/merge',
    'git push origin main',
    'git push origin HEAD:main',
    'git push --force origin HEAD:refs/heads/main',
  ]) assert.equal(run(command), 2, command);
  for (const command of [
    'gh pr view 12',
    'git push -u origin fix/main-window',
    'node scripts/land-pr.mjs 12',
    'grep -rn "gh pr merge" .claude',
  ]) assert.equal(run(command), 0, command);
});
