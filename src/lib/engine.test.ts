import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseRoute, modeAfterSetup, NO_ENGINE, upgradeSettings, type RouteInput } from './engine.ts';

const advice = JSON.parse(readFileSync(new URL('../i18n/ui/en.json', import.meta.url), 'utf8'));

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
      assert.ok(chosen.via === 'none' && advice[chosen.reason].match(/Settings|Open Voice Prompt/));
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
    assert.ok(chosen.via === 'none' && advice[chosen.reason].match(/Settings/));
  }
});

test('a prompt template keeps on-device speech on the device and only sends the text', () => {
  const template = { outputPrompt: 'ralph-wiggum', mode: 'translate' as const };
  assert.deepEqual(route({ ...template, hasTextKey: true }), { via: 'local', translate: false, rewrite: true });
  assert.equal(route(template).via, 'none');
  assert.equal(route({ ...template, hasTextKey: true, hasSpeechKey: true, status: NO_ENGINE }).via, 'none');
});

test('settings from before on-device dictation keep their behaviour', () => {
  assert.deepEqual(upgradeSettings({ sourceLanguage: 'tr', autoPaste: false }, true), {
    sourceLanguage: 'tr',
    autoPaste: false,
    engine: 'cloud',
    mode: 'translate',
    typeAtCursor: true,
  });
  assert.deepEqual(upgradeSettings({ autoPaste: true }, true), {
    autoPaste: true,
    engine: 'cloud',
    mode: 'translate',
    typeAtCursor: false,
  });
  const current = { engine: 'local', mode: 'dictate', autoPaste: true };
  assert.deepEqual(upgradeSettings(current, true), current);
  assert.deepEqual(upgradeSettings(undefined, true), {});
});

test('setup ends in a mode that works, and keeps the mode when nothing speaks against it', () => {
  const noTranslation = { supported: true, installed: true, translation: 'unsupported' } as const;
  const after = (change: Partial<Parameters<typeof modeAfterSetup>[0]>) =>
    modeAfterSetup({ engine: 'local', mode: 'translate', language: 'tr', status: ready.status, ...change });
  assert.equal(after({}), 'translate');
  assert.equal(after({ mode: 'dictate' }), 'translate');
  assert.equal(after({ engine: 'tinyasr', status: noTranslation }), 'dictate');
  assert.equal(after({ language: 'en-US', status: noTranslation }), 'translate');
  assert.equal(after({ status: null }), 'translate');
  assert.equal(after({ status: NO_ENGINE }), 'translate');
  assert.equal(after({ engine: 'cloud', mode: 'dictate', status: null }), 'translate');
});

test('settings that chose the Apple engine off the Mac move to one that runs there', () => {
  const saved = { engine: 'local', mode: 'translate', sourceLanguage: 'tr' };
  assert.deepEqual(upgradeSettings(saved, false), { engine: 'tinyasr', mode: 'dictate', sourceLanguage: 'tr' });
  const cloud = { engine: 'cloud', mode: 'translate' };
  assert.deepEqual(upgradeSettings(cloud, false), cloud);
});
