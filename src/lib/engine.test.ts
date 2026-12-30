import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseRoute, localeFor, NO_ENGINE, upgradeSettings, type RouteInput } from './engine.ts';

const ready: RouteInput = {
  engine: 'local',
  mode: 'dictate',
  outputPrompt: 'default-translation',
  hasSpeechKey: false,
  hasTextKey: false,
  language: 'tr',
  status: { supported: true, installed: true, translation: 'installed' },
};
const route = (change: Partial<RouteInput>) => chooseRoute({ ...ready, ...change });

test('localeFor adds a region and resolves auto from the system', () => {
  assert.equal(localeFor('tr', 'en-GB'), 'tr-TR');
  assert.equal(localeFor('auto', 'en-GB'), 'en-GB');
  assert.equal(localeFor('auto', 'tr'), 'tr-TR');
});

test('local engine is used when it can do the job', () => {
  assert.deepEqual(route({}), { via: 'local', translate: false, rewrite: false });
  assert.deepEqual(route({ mode: 'translate' }), { via: 'local', translate: true, rewrite: false });
  assert.deepEqual(route({ mode: 'translate', language: 'en' }), { via: 'local', translate: false, rewrite: false });
});

test('on-device speech never goes to the cloud on its own, even with a key', () => {
  const noTranslation = { ...ready.status, translation: 'supported' as const };
  for (const change of [
    { status: NO_ENGINE },
    { status: { ...ready.status, installed: false } },
    { mode: 'translate' as const, status: noTranslation },
  ]) {
    for (const hasKey of [true, false]) {
      const chosen = route({ ...change, hasSpeechKey: hasKey, hasTextKey: hasKey });
      assert.ok(chosen.via === 'none' && /Settings|Open Voice Prompt/.test(chosen.reason));
    }
  }
});

test('the cloud engine needs a speech key, and a text key only when it rewrites', () => {
  const cloud = { engine: 'cloud' as const, hasSpeechKey: true };
  assert.deepEqual(route(cloud), { via: 'cloud' });
  assert.deepEqual(route({ ...cloud, mode: 'translate', hasTextKey: true }), { via: 'cloud' });
  assert.deepEqual(route({ ...cloud, mode: 'translate', language: 'en' }), { via: 'cloud' });
  for (const change of [
    { ...cloud, hasSpeechKey: false, hasTextKey: true },
    { ...cloud, mode: 'translate' as const },
    { ...cloud, mode: 'translate' as const, language: 'auto' },
    { ...cloud, outputPrompt: 'ralph-wiggum' },
  ]) {
    const chosen = route(change);
    assert.ok(chosen.via === 'none' && /Settings/.test(chosen.reason));
  }
});

test('a prompt template keeps on-device speech on the device and only sends the text', () => {
  const template = { outputPrompt: 'ralph-wiggum', mode: 'translate' as const };
  assert.deepEqual(route({ ...template, hasTextKey: true }), { via: 'local', translate: false, rewrite: true });
  assert.equal(route(template).via, 'none');
  assert.equal(route({ ...template, hasTextKey: true, hasSpeechKey: true, status: NO_ENGINE }).via, 'none');
});

test('settings from before on-device dictation keep their behaviour', () => {
  assert.deepEqual(upgradeSettings({ sourceLanguage: 'tr', autoPaste: false }), {
    sourceLanguage: 'tr',
    autoPaste: false,
    engine: 'cloud',
    mode: 'translate',
    typeAtCursor: true,
  });
  assert.deepEqual(upgradeSettings({ autoPaste: true }), {
    autoPaste: true,
    engine: 'cloud',
    mode: 'translate',
    typeAtCursor: false,
  });
  const current = { engine: 'local', mode: 'dictate', autoPaste: true };
  assert.deepEqual(upgradeSettings(current), current);
  assert.deepEqual(upgradeSettings(undefined), {});
});
