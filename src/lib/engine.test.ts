import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRoute, localeFor, NO_ENGINE, upgradeSettings, type RouteInput } from './engine.ts';

const ready: RouteInput = {
  engine: 'local',
  mode: 'dictate',
  outputPrompt: 'default-translation',
  hasApiKey: false,
  locale: 'tr-TR',
  status: { supported: true, installed: true, translation: 'installed' },
};
const route = (change: Partial<RouteInput>) => chooseRoute({ ...ready, ...change });

test('localeFor adds a region and resolves auto from the system', () => {
  assert.equal(localeFor('tr', 'en-GB'), 'tr-TR');
  assert.equal(localeFor('auto', 'en-GB'), 'en-GB');
  assert.equal(localeFor('auto', 'tr'), 'tr-TR');
});

test('local engine is used when it can do the job', () => {
  assert.deepEqual(route({}), { via: 'local', translate: false });
  assert.deepEqual(route({ mode: 'translate' }), { via: 'local', translate: true });
  assert.deepEqual(route({ mode: 'translate', locale: 'en-US' }), { via: 'local', translate: false });
});

test('on-device speech never goes to OpenAI on its own, even with a key', () => {
  const noTranslation = { ...ready.status, translation: 'supported' as const };
  for (const change of [
    { status: NO_ENGINE },
    { status: { ...ready.status, installed: false } },
    { mode: 'translate' as const, status: noTranslation },
  ]) {
    for (const hasApiKey of [true, false]) {
      const chosen = route({ ...change, hasApiKey });
      assert.ok(chosen.via === 'none' && /Settings|Open Voice Prompt/.test(chosen.reason));
    }
  }
});

test('OpenAI is used when chosen, or when the output format needs it', () => {
  for (const change of [
    { outputPrompt: 'ralph-wiggum' },
    { engine: 'openai' as const },
  ]) {
    assert.deepEqual(route({ ...change, hasApiKey: true }), { via: 'openai' });
    const without = route(change);
    assert.ok(without.via === 'none' && /Settings/.test(without.reason));
  }
});

test('settings from before on-device dictation keep their behaviour', () => {
  assert.deepEqual(upgradeSettings({ sourceLanguage: 'tr', autoPaste: false }), {
    sourceLanguage: 'tr',
    autoPaste: false,
    engine: 'openai',
    mode: 'translate',
    typeAtCursor: true,
  });
  assert.deepEqual(upgradeSettings({ autoPaste: true }), {
    autoPaste: true,
    engine: 'openai',
    mode: 'translate',
    typeAtCursor: false,
  });
  const current = { engine: 'local', mode: 'dictate', autoPaste: true };
  assert.deepEqual(upgradeSettings(current), current);
  assert.deepEqual(upgradeSettings(undefined), {});
});
