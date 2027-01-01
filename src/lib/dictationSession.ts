import { diffText, singleLine } from './liveText.ts';
import type { VoiceMatcher } from './voiceCommands.ts';

// The engine's JSON lines, forwarded by Rust as "dictation" events
export type DictationEvent =
  | { type: 'ready' }
  | { type: 'partial'; text: string }
  | { type: 'final'; text: string; translation?: string }
  | { type: 'preview'; translation: string }
  | { type: 'done' }
  | { type: 'error'; message: string };

type TypeText = (backspaces: number, text: string) => Promise<void>;

// Keeps the focused text field in step with a changing text. One call at a time, and always
// towards the newest version: revisions that arrive during a call are skipped, not replayed.
export function createTyper(type: TypeText) {
  let typed = '';
  let target = '';
  let error: string | null = null;
  let queue = Promise.resolve();

  const step = async () => {
    if (error !== null || typed === target) return;
    const next = target;
    const { backspaces, text } = diffText(typed, next);
    try {
      await type(backspaces, text);
      typed = next;
    } catch (err) {
      // What is in the field is unknown now, so nothing more can be typed safely
      error = String(err);
    }
  };

  return {
    update(text: string) {
      target = singleLine(text);
      queue = queue.then(step);
    },
    // Resolves once typing has settled, with the error that stopped it, if any
    flush: () => queue.then(() => error),
  };
}

export interface DictationPort {
  listen(handler: (event: DictationEvent) => void): Promise<() => void>;
  start(): Promise<void>;
  stop(): Promise<void>;
  type: TypeText;
  onListening(): void;
  onStopping(): void;
  onLiveText(text: string): void;
}

export interface DictationOptions {
  translate: boolean;
  matcher: VoiceMatcher | null;
  typeAtCursor: boolean;
  cancelled?: AbortSignal;
  eraseOnCancel?: boolean;
  timeoutMs: number; // silence from the engine, after stop, that counts as a hang
}

export interface DictationResult {
  source: string;
  output: string;
  error: string | null;
  typingError: string | null;
}

// Japanese and Chinese do not put spaces between sentences
function join(before: string, after: string): string {
  const next = after.trim();
  if (!before || !next) return before || next;
  return /[\u3000-\u9fff\uff00-\uffef]$/.test(before) ? before + next : `${before} ${next}`;
}

// One dictation from start to finish. Always resolves: an error half way through must not
// lose the words that were already recognised.
export async function runDictation(
  port: DictationPort,
  options: DictationOptions,
  stopRequested: Promise<void>
): Promise<DictationResult> {
  let finals = '';
  let translations = '';
  let partial = '';
  let preview = '';

  const source = () => join(finals, partial);
  const spoken = () => options.matcher?.apply(source()) ?? source();
  const output = () => {
    if (!options.translate) return spoken();
    return options.matcher?.applyTo(finals, translations) ?? translations;
  };

  // What the user sees: the translation as soon as there is one, unfinished words included
  const live = () => {
    const translation = options.translate ? join(translations, preview) : '';
    if (!translation) return spoken();
    return options.matcher?.applyTo(source(), translation) ?? translation;
  };

  const typer = createTyper(port.type);
  let end: (error: string | null) => void = () => {};
  const ended = new Promise<string | null>((resolve) => (end = resolve));

  let stopping = false;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const watch = () => {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => end('Speech recognition did not finish.'), options.timeoutMs);
  };

  const unlisten = await port.listen((event) => {
    if (stopping) watch();
    switch (event.type) {
      case 'partial':
        partial = event.text;
        break;
      case 'final':
        finals = join(finals, event.text);
        translations = join(translations, event.translation ?? event.text);
        partial = '';
        preview = '';
        break;
      case 'preview':
        preview = event.translation;
        break;
      case 'done':
        return end(null);
      case 'error':
        return end(event.message);
      default:
        return;
    }
    if (options.cancelled?.aborted) return;
    port.onLiveText(live());
    if (options.typeAtCursor) typer.update(output());
  });

  const finish = async (error: string | null): Promise<DictationResult> => {
    clearTimeout(watchdog);
    unlisten();
    const typingError = await typer.flush();
    // Words the engine never got to finalise have no translation; untranslated beats lost
    if (error !== null && options.translate) translations = join(translations, partial);
    return { source: source(), output: output(), error, typingError };
  };

  try {
    await port.start();
  } catch (err) {
    return finish(String(err));
  }
  port.onListening();

  const stopped = await Promise.race([stopRequested.then(() => true), ended.then(() => false)]);
  if (stopped) port.onStopping();
  stopping = true;
  watch();
  // Also after an engine error, because the microphone is still open then
  await port.stop().catch((err) => end(String(err)));
  if (options.cancelled?.aborted && options.eraseOnCancel) typer.update('');
  return finish(await ended);
}
