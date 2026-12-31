import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMatcher, phraseKey, phrasesFor, type PhraseEdits } from './voiceCommands.ts';

const pack = (code: string) => JSON.parse(readFileSync(new URL(`../i18n/voice/${code}.json`, import.meta.url), 'utf8'));
const english = pack('en');
const speaking = (code: string, edits: PhraseEdits = {}) => createMatcher({ packs: [pack(code), english], english, edits });
const { apply: applyVoiceCommand, applyTo } = speaking('tr');

const cases = (name: string, table: [string, string][]) =>
  test(name, () => {
    for (const [input, expected] of table) assert.equal(applyVoiceCommand(input), expected);
  });

cases('real recogniser output', [
  ['By the Way bu fonksiyon ne işe yarıyor', '/btw bu fonksiyon ne işe yarıyor'],
  ['Plan modu giriş sayfasını yeniden tasarla', '/plan giriş sayfasını yeniden tasarla'],
  ['Slash compact', '/compact'],
  ['Kod incelemesi yap', '/code-review'],
  ['Hedef koy bütün testler geçsin', '/goal bütün testler geçsin'],
  ['Ultra hint bu hatayı bul', 'ultrathink bu hatayı bul'],
]);

cases('slash mishearings', [
  ['Flash compact.', '/compact'],
  ['Sılaş compact', '/compact'],
  ['Slaş code review', '/code-review'],
  ['SLASH security-review', '/security-review'],
  ['Slash loop testleri çalıştır', '/loop testleri çalıştır'],
  ['Slash by the way neden', '/btw neden'],
]);

cases('Turkish letters fold in either case and without diacritics', [
  ['BAĞLAMI SIKIŞTIR', '/compact'],
  ['baglami sikistir', '/compact'],
  ['GERİ SAR', '/rewind'],
  ['Geri sar', '/rewind'],
  ['gerı sar', '/rewind'],
  ['Geri\u0307 sar', '/rewind'],
]);

cases('punctuation around the phrase', [
  ['By the way, neden?', '/btw neden?'],
  ['By the way.', '/btw'],
  ['Plan modu: önce testler', '/plan önce testler'],
  ['By the way .env dosyası nerede', '/btw .env dosyası nerede'],
  ['Kod incelemesi yap!', '/code-review'],
]);

cases('ordinary speech is left alone', [
  ['Bu arada testler geçmiyor', 'Bu arada testler geçmiyor'],
  ['Bunu by the way ekledim', 'Bunu by the way ekledim'],
  ['Hedef kitlemiz geliştiriciler', 'Hedef kitlemiz geliştiriciler'],
  ['Hedefimiz testleri geçirmek', 'Hedefimiz testleri geçirmek'],
  ["Plan modu'nda çalışalım", "Plan modu'nda çalışalım"],
  ['Kod incelemesi yaptıktan sonra bana yaz', 'Kod incelemesi yaptıktan sonra bana yaz'],
  ['Slash compact komutu ne yapıyor', 'Slash compact komutu ne yapıyor'],
  ['Flash model çok hızlı', 'Flash model çok hızlı'],
  ['Döngü içinde hata var', 'Döngü içinde hata var'],
  ['Planı güncelle', 'Planı güncelle'],
  ['/compact', '/compact'],
  ['', ''],
]);

test('longest phrase wins', () => {
  assert.equal(applyVoiceCommand('Plan moduna geç önce testler'), '/plan önce testler');
  assert.equal(applyVoiceCommand('Set a goal tests pass'), '/goal tests pass');
});

test('translated text takes the command from the source', () => {
  const to = applyTo;
  assert.equal(to('By the way bu ne', 'By the way, what is this?'), '/btw what is this?');
  // The translator reworded the phrase: keep the command and lose no words
  assert.equal(to('Hedef koy testler geçsin', 'Target: tests pass'), '/goal Target: tests pass');
  assert.equal(to('Kod incelemesi yap', 'Do a code inspection'), '/code-review');
  assert.equal(to('Hedef koy', 'Set target'), '/goal');
  // "Bu arada" translates to "By the way" but was never a command
  assert.equal(to('Bu arada testler geçti', 'By the way, tests passed'), 'By the way, tests passed');
});

test('languages without spaces and other scripts match and leave a clean message', () => {
  const cases: [string, string, string][] = [
    ['zh', '计划模式重新设计登录页面', '/plan 重新设计登录页面'],
    ['zh', '计划模式：先写测试', '/plan 先写测试'],
    ['ja', 'プランモードでログイン画面を直して', '/plan ログイン画面を直して'],
    ['zh', 'By the way 这个函数是做什么的', '/btw 这个函数是做什么的'],
    ['hy', 'Պլանի ռեժիմ՝ ի՞նչ', '/plan ի՞նչ'],
  ];
  for (const [code, spoken, typed] of cases) assert.equal(speaking(code).apply(spoken), typed);
});

test('a curly apostrophe and a zero-width joiner make no difference', () => {
  assert.equal(phraseKey('niveau d’effort'), phraseKey("Niveau d'effort"));
  assert.equal(phraseKey('ප්\u200Dරශ්නය'), phraseKey('ප්රශ්නය'));
});

test('own phrases work in any language and removed ones stop working', () => {
  const edits = { '/usage': { added: ['limitim ne'], removed: [phraseKey('kullanımı göster')] } };
  const { apply } = speaking('tr', edits);
  assert.equal(apply('Limitim ne?'), '/usage');
  assert.equal(apply('Kullanımı göster'), 'Kullanımı göster');
  assert.equal(apply('Show usage'), '/usage');
  assert.deepEqual(phrasesFor('/usage', { packs: [pack('tr'), english], edits }), ['limitim ne', 'kullanım limitim', 'show usage']);
});

test('a mishearing goes with the last phrase of its command', () => {
  const removed = english.commands.ultrathink.phrases.map(phraseKey);
  const { apply } = createMatcher({ packs: [english], english, edits: { ultrathink: { added: [], removed } } });
  assert.equal(apply('ultra hint find it'), 'ultra hint find it');
});
