import test from 'node:test';
import assert from 'node:assert/strict';
import { englishName, localeFor, matchLanguage, SPOKEN_LANGUAGES, systemLanguage } from './languages.ts';

test('localeFor adds a region and resolves auto from the system', () => {
  assert.equal(localeFor('tr', 'en-GB'), 'tr-TR');
  assert.equal(localeFor('auto', 'en-GB'), 'en-GB');
  assert.equal(localeFor('auto', 'tr'), 'tr-TR');
});

test('every on-device language keeps the region the user chose', () => {
  assert.equal(localeFor('en-GB'), 'en-GB');
  assert.equal(localeFor('zh-TW'), 'zh-TW');
  assert.equal(localeFor('yue'), 'yue-CN');
  assert.equal(localeFor('no'), 'nb-NO');
});

test('the system language finds the closest language on offer', () => {
  const app = ['en', 'tr', 'es', 'pt', 'pt-PT', 'zh', 'zh-TW', 'no', 'tl', 'he'];
  const match = (tag: string) => matchLanguage(tag, app);
  assert.deepEqual(['tr-TR', 'es-MX', 'pt-BR', 'pt', 'pt-AO'].map(match), ['tr', 'es', 'pt', 'pt', 'pt-PT']);
  assert.deepEqual(['zh-CN', 'zh-Hant-TW', 'zh-HK', 'yue-HK', 'zh-Hant'].map(match), ['zh', 'zh-TW', 'zh-TW', 'zh-TW', 'zh-TW']);
  assert.deepEqual(['nb-NO', 'nn-NO', 'fil-PH', 'iw', 'xx-YY'].map(match), ['no', 'no', 'tl', 'he', 'en']);
});

test('a system without a proper language gets English', () => {
  for (const tag of ['C', 'POSIX', 'en_US.UTF-8', '']) assert.equal(matchLanguage(tag, ['tr', 'en']), 'en');
});

test('the system language is named as it is, also when nothing on offer matches', () => {
  assert.deepEqual(['tr-TR', 'en-US', 'en-GB', 'zh-Hant-TW', 'nb-NO', 'C'].map(systemLanguage), ['tr', 'en', 'en-GB', 'zh-TW', 'no', 'en']);
  assert.equal(systemLanguage('eo'), 'eo');
});

test('spoken languages are listed once and have a name', () => {
  assert.equal(new Set(SPOKEN_LANGUAGES).size, SPOKEN_LANGUAGES.length);
  for (const code of SPOKEN_LANGUAGES) assert.notEqual(englishName(code), code);
});
