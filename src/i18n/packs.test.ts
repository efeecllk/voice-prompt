import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createMatcher, phraseKey, VOICE_COMMANDS, type VoicePack } from '../lib/voiceCommands.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const codes = (folder: string) => readdirSync(new URL(folder, import.meta.url)).map((file) => file.replace('.json', '')).sort();
const placeholders = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([name]) => name).sort();

const english: Record<string, string> = read('./ui/en.json');
const englishVoice: VoicePack = read('./voice/en.json');

const VERBATIM = ['Claude Code', 'CLAUDE.md', 'Voice Prompt', 'macOS', 'API', 'Ralph'];

for (const code of codes('./ui')) {
  test(`${code} interface texts`, () => {
    const texts: Record<string, string> = read(`./ui/${code}.json`);
    assert.deepEqual(Object.keys(texts), Object.keys(english), 'same keys, in the same order');
    for (const [key, text] of Object.entries(texts)) {
      assert.ok(text.trim() && text === text.trim(), `${key} is empty or padded`);
      assert.deepEqual(placeholders(text), placeholders(english[key]), `${key} has other placeholders`);
      assert.doesNotMatch(text, /—|\n/, `${key} has an em dash or a line break`);
      for (const name of VERBATIM) {
        if (english[key].includes(name)) assert.ok(text.includes(name), `${key} must keep "${name}"`);
      }
    }
  });
}

for (const code of codes('./voice')) {
  test(`${code} voice phrases`, () => {
    const pack: VoicePack = read(`./voice/${code}.json`);
    assert.ok(pack.slash.length > 0, 'slash is missing');
    assert.deepEqual(Object.keys(pack.commands), VOICE_COMMANDS.map((c) => c.command), 'same commands, in the same order');
    const { apply } = createMatcher({ packs: [pack, englishVoice], english: englishVoice, edits: {} });
    const owner = new Map<string, string>();
    for (const { command } of VOICE_COMMANDS) {
      const { phrases, heardAs = [] } = pack.commands[command];
      assert.ok(phrases.length > 0, `${command} has no phrase`);
      for (const phrase of [...phrases, ...heardAs]) {
        const key = phraseKey(phrase);
        assert.ok(!owner.has(key), `"${phrase}" is listed twice: ${owner.get(key)} and ${command}`);
        owner.set(key, command);
        assert.equal(apply(phrase), command, phrase);
      }
      for (const slash of pack.slash) {
        assert.equal(apply(`${slash} ${command.replace('/', '').replaceAll('-', ' ')}`), command, `${slash} ${command}`);
      }
    }
  });
}

test('every interface language has voice phrases', () => {
  const voices = new Set(codes('./voice'));
  assert.deepEqual(codes('./ui').filter((code) => !voices.has(code)), []);
});
