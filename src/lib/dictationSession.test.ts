import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMatcher } from './voiceCommands.ts';
import {
  createTyper,
  runDictation,
  type DictationEvent,
  type DictationOptions,
} from './dictationSession.ts';

const pack = (code: string) => JSON.parse(readFileSync(new URL(`../i18n/voice/${code}.json`, import.meta.url), 'utf8'));
const matcher = createMatcher({ packs: [pack('tr'), pack('en')], english: pack('en'), edits: {} });

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// A text field that applies what the typer sends, with each call held until released
function field() {
  let text = '';
  const waiting: (() => void)[] = [];
  const calls: string[] = [];
  let active = 0;
  return {
    calls,
    get text() {
      return text;
    },
    release: async () => {
      waiting.shift()?.();
      await tick();
    },
    type: async (backspaces: number, added: string) => {
      assert.equal(++active, 1, 'calls must not overlap');
      await new Promise<void>((resolve) => waiting.push(resolve));
      active--;
      text = text.slice(0, text.length - backspaces) + added;
      calls.push(added);
    },
  };
}

test('typer is serial and skips to the newest target', async () => {
  const f = field();
  const typer = createTyper(f.type);
  for (const t of ['a', 'ab', 'abc', 'xyz']) typer.update(t);
  await tick();
  await f.release();
  await f.release();
  await typer.flush();
  assert.equal(f.text, 'xyz');
  assert.ok(f.calls.length <= 2);
});

test('typer stops for good after a failure', async () => {
  let calls = 0;
  const typer = createTyper(async () => {
    calls++;
    throw 'focus-changed';
  });
  typer.update('a');
  await typer.flush();
  typer.update('ab');
  assert.equal(await typer.flush(), 'focus-changed');
  assert.equal(calls, 1);
});

function setup(options: Partial<DictationOptions> = {}, port: { start?: () => Promise<void>; type?: () => Promise<void> } = {}) {
  let handler: (event: DictationEvent) => void = () => {};
  let requestStop = () => {};
  const stopRequested = new Promise<void>((resolve) => (requestStop = resolve));
  const log: string[] = [];
  const spoken: string[] = [];
  let typed = '';
  const result = runDictation(
    {
      listen: async (h) => {
        handler = h;
        return () => log.push('unlisten');
      },
      start: async () => {
        log.push('start');
        await port.start?.();
      },
      stop: async () => {
        log.push('stop');
      },
      type: async (backspaces, text) => {
        await port.type?.();
        typed = typed.slice(0, typed.length - backspaces) + text;
      },
      onListening: () => log.push('listening'),
      onStopping: () => log.push('stopping'),
      onLiveText: (text) => spoken.push(text),
    },
    { translate: false, matcher, typeAtCursor: true, timeoutMs: 50, ...options },
    stopRequested
  );
  return {
    result,
    log,
    spoken,
    typed: () => typed,
    stop: () => requestStop(),
    emit: async (...events: DictationEvent[]) => {
      await tick();
      events.forEach((e) => handler(e));
      await tick();
    },
  };
}

test('dictation revises partials, joins finals and applies the command', async () => {
  const s = setup();
  await s.emit({ type: 'ready' }, { type: 'partial', text: 'By the' });
  assert.equal(s.typed(), 'By the');
  await s.emit({ type: 'partial', text: 'By the way bu' });
  assert.equal(s.typed(), '/btw bu');
  await s.emit({ type: 'final', text: 'By the way bu ne.' }, { type: 'partial', text: ' Neden' });
  assert.equal(s.typed(), '/btw bu ne. Neden');
  s.stop();
  await s.emit({ type: 'final', text: 'Neden?\n' }, { type: 'done' });
  assert.deepEqual(await s.result, {
    source: 'By the way bu ne. Neden?',
    output: '/btw bu ne. Neden?',
    error: null,
    typingError: null,
  });
  assert.equal(s.typed(), '/btw bu ne. Neden?');
  assert.deepEqual(s.log, ['start', 'listening', 'stopping', 'stop', 'unlisten']);
});

test('translate types finals only and takes the command from the source', async () => {
  const s = setup({ translate: true });
  await s.emit({ type: 'partial', text: 'Plan modu testleri' });
  assert.equal(s.typed(), '');
  assert.deepEqual(s.spoken, ['/plan testleri']);
  await s.emit({ type: 'final', text: 'Plan modu testleri yaz.', translation: 'Plan mode write the tests.' });
  assert.equal(s.typed(), '/plan write the tests.');
  s.stop();
  await s.emit({ type: 'done' });
  assert.equal((await s.result).output, '/plan write the tests.');
});

test('stopping before start has finished still stops the recording', async () => {
  let started = () => {};
  const s = setup({}, { start: () => new Promise((resolve) => (started = resolve)) });
  await tick();
  s.stop();
  await tick();
  assert.deepEqual(s.log, ['start']);
  started();
  await s.emit({ type: 'ready' }, { type: 'done' });
  assert.equal((await s.result).output, '');
  assert.equal(s.log.filter((l) => l === 'stop').length, 1);
});

test('a failed start reports the reason', async () => {
  const s = setup({}, { start: () => Promise.reject('No microphone') });
  assert.equal((await s.result).error, 'No microphone');
  assert.ok(s.log.includes('unlisten') && !s.log.includes('listening'));
});

test('an engine error keeps what was said and closes the microphone', async () => {
  const s = setup();
  await s.emit({ type: 'final', text: 'Merhaba' }, { type: 'partial', text: 'dün' }, { type: 'error', message: 'boom' });
  const result = await s.result;
  assert.equal(result.error, 'boom');
  assert.equal(result.output, 'Merhaba dün');
  assert.ok(s.log.includes('stop') && !s.log.includes('stopping'));
});

test('losing focus stops typing but not transcribing', async () => {
  let focused = true;
  const s = setup({}, { type: async () => { if (!focused) throw 'focus-changed'; } });
  await s.emit({ type: 'final', text: 'Bir' });
  focused = false;
  await s.emit({ type: 'final', text: 'iki' });
  focused = true;
  await s.emit({ type: 'final', text: 'üç' });
  s.stop();
  await s.emit({ type: 'done' });
  const result = await s.result;
  assert.equal(s.typed(), 'Bir');
  assert.equal(result.output, 'Bir iki üç');
  assert.equal(result.typingError, 'focus-changed');
});

test('an engine that never finishes does not hang the app', async () => {
  const s = setup();
  await s.emit({ type: 'final', text: 'Merhaba' });
  s.stop();
  const result = await s.result;
  assert.equal(result.output, 'Merhaba');
  assert.match(result.error ?? '', /did not finish/);
});

function cancellable(options: Partial<DictationOptions> = {}, port: Parameters<typeof setup>[1] = {}) {
  const cancel = new AbortController();
  const s = setup({ cancelled: cancel.signal, eraseOnCancel: true, ...options }, port);
  return { ...s, cancel: () => { cancel.abort(); s.stop(); } };
}

test('cancelling erases what was typed and ignores what still arrives', async () => {
  const s = cancellable();
  await s.emit({ type: 'final', text: 'Merhaba dünya' });
  assert.equal(s.typed(), 'Merhaba dünya');
  s.cancel();
  await s.emit({ type: 'final', text: 'geç kalan' });
  assert.equal(s.typed(), '');
  await s.emit({ type: 'done' });
  await s.result;
  assert.equal(s.typed(), '');
  assert.deepEqual(s.spoken, ['Merhaba dünya']);
  assert.ok(s.log.includes('stop'));
});

test('cancelling erases nothing once the user has taken over', async () => {
  let focused = true;
  const s = cancellable({}, { type: async () => { if (!focused) throw 'focus-changed'; } });
  await s.emit({ type: 'final', text: 'Bir' });
  focused = false;
  await s.emit({ type: 'final', text: 'iki' });
  focused = true;
  s.cancel();
  await s.emit({ type: 'done' });
  await s.result;
  assert.equal(s.typed(), 'Bir');
});

test('cancelling leaves the typed text where erasing is not safe', async () => {
  const s = cancellable({ eraseOnCancel: false });
  await s.emit({ type: 'final', text: 'Bir' });
  s.cancel();
  await s.emit({ type: 'done' });
  await s.result;
  assert.equal(s.typed(), 'Bir');
});

test('nothing is typed when typing is off', async () => {
  const s = setup({ typeAtCursor: false });
  await s.emit({ type: 'final', text: 'Merhaba' });
  s.stop();
  await s.emit({ type: 'done' });
  assert.equal((await s.result).output, 'Merhaba');
  assert.equal(s.typed(), '');
});

test('translate shows English while speaking but types only finished sentences', async () => {
  const s = setup({ translate: true });
  await s.emit({ type: 'partial', text: 'Testleri' });
  assert.equal(s.spoken.at(-1), 'Testleri');
  await s.emit({ type: 'preview', translation: 'The tests' }, { type: 'partial', text: 'Testleri yaz' });
  assert.equal(s.spoken.at(-1), 'The tests');
  assert.equal(s.typed(), '');
  await s.emit({ type: 'final', text: 'Testleri yaz.', translation: 'Write the tests.' });
  await s.emit({ type: 'partial', text: 'Sonra' }, { type: 'preview', translation: 'Then' });
  assert.equal(s.spoken.at(-1), 'Write the tests. Then');
  assert.equal(s.typed(), 'Write the tests.');
  s.stop();
  await s.emit({ type: 'final', text: 'Sonra dur.', translation: 'Then stop.' }, { type: 'done' });
  assert.equal((await s.result).output, 'Write the tests. Then stop.');
});

test('an engine error in translate mode keeps the untranslated rest', async () => {
  const s = setup({ translate: true });
  await s.emit(
    { type: 'final', text: 'Testleri yaz', translation: 'Write the tests' },
    { type: 'partial', text: ' sonra' },
    { type: 'error', message: 'boom' }
  );
  assert.equal((await s.result).output, 'Write the tests sonra');
});
