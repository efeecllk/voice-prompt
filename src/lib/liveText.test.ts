import test from 'node:test';
import assert from 'node:assert/strict';
import { diffText, singleLine, withoutControls } from './liveText.ts';

test('diffText keeps the common prefix', () => {
  assert.deepEqual(diffText('', 'merhaba'), { backspaces: 0, text: 'merhaba' });
  assert.deepEqual(diffText('merhaba', 'merhaba'), { backspaces: 0, text: '' });
  assert.deepEqual(diffText('merhaba', 'merhaba dünya'), { backspaces: 0, text: ' dünya' });
  assert.deepEqual(diffText('by the way', '/btw'), { backspaces: 10, text: '/btw' });
  assert.deepEqual(diffText('kapı', 'kapıyı aç'), { backspaces: 0, text: 'yı aç' });
  assert.deepEqual(diffText('abc', ''), { backspaces: 3, text: '' });
});

test('diffText counts what one backspace deletes', () => {
  assert.deepEqual(diffText('a👨‍👩‍👧', 'a'), { backspaces: 1, text: '' });
  assert.deepEqual(diffText('👍🏽', '👍🏻'), { backspaces: 1, text: '👍🏻' });
  // A combining mark changes the letter before it
  assert.deepEqual(diffText('as', 'as\u0327'), { backspaces: 1, text: 's\u0327' });
});

test('singleLine never leaves a character that could submit', () => {
  assert.equal(singleLine('a\n\n- b\r\nc\td\u2028e'), 'a - b c d e');
  assert.equal(singleLine('a  b'), 'a  b');
});

test('an automatic paste holds no control character at all', () => {
  assert.doesNotMatch(withoutControls(singleLine('a\r\nb\n\nc\td\u000be\u0085f\u001b[201~\u2028g')), /[\p{Cc}\u2028\u2029]/u);
});

test('withoutControls drops escape sequences but keeps lines', () => {
  assert.equal(withoutControls('a\r\nb\tç\u001b[201~\u0000\u009b'), 'a\nb\tç[201~');
});
