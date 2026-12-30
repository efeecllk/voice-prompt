import { readFileSync } from 'node:fs';

// A reminder for an agent that forgets the route, not a wall: a shell has endless spellings.
// Branch protection on GitHub is what makes it a wall.
const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'));
const command = input?.command ?? '';
const plain = command.replace(/\\\n/g, ' ').replace(/(["'])([\w./:+-]*)\1/g, '$2');
const start = String.raw`(?:^|[;&|(\n]\s*)(?:(?:\w+=\S*|command|env|exec|sudo|time)\s+)*`;
const options = String.raw`(?:\s+-{1,2}[\w-]+(?:[= ][^\s-]\S*)?)*`;
const blocked = [
  [`${start}gh${options}\\s+pr${options}\\s+merge\\b`, 'gh pr merge'],
  [`${start}gh\\s+api\\b[^;&|\\n]*(?:pulls/\\d+/merge\\b|git/refs/heads/main\\b)`, 'a merge through the API'],
  [`${start}gh\\s+api\\s+graphql\\b[\\s\\S]*(?:mergePullRequest|enablePullRequestAutoMerge|updateRef)`, 'a merge through GraphQL'],
  [`${start}git${options}\\s+push\\b[^;&|\\n]*[\\s:+](?:refs/heads/)?main(?:\\s|$)`, 'a push to main'],
].find(([pattern]) => new RegExp(pattern).test(plain));

if (blocked) {
  console.error(
    `Blocked: ${blocked[1]}. Pull requests land through \`node scripts/land-pr.mjs <number>\`, ` +
      'which checks CI and the independent verdict first. See .claude/skills/land-pr/SKILL.md.'
  );
  process.exit(2);
}
if (/land-pr[\s\S]*owner-approved/.test(command.replace(/["'\\\n]/g, ''))) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: 'This lands a change to the merge gates. Only the owner can allow it.',
      },
    })
  );
}
