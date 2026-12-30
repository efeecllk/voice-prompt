import { readFileSync } from 'node:fs';

const { tool_input: input } = JSON.parse(readFileSync(0, 'utf8'));
const command = input?.command ?? '';
const start = String.raw`(?:^|[;&|(\n]\s*)(?:\w+=\S+\s+)*`;
const blocked = [
  [new RegExp(`${start}gh\\s+pr\\s+merge\\b`), 'gh pr merge'],
  [new RegExp(`${start}gh\\s+api\\b[^;&|\\n]*pulls/\\d+/merge\\b`), 'the merge API'],
  [new RegExp(`${start}git\\s+push\\b[^;&|\\n]*[\\s:](?:refs/heads/)?main(?:\\s|$)`), 'a push to main'],
].find(([pattern]) => pattern.test(command));

if (blocked) {
  console.error(
    `Blocked: ${blocked[1]}. Pull requests land through \`node scripts/land-pr.mjs <number>\`, ` +
      'which checks CI and the independent verdict first. See .claude/skills/land-pr/SKILL.md.'
  );
  process.exit(2);
}
