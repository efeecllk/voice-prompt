import { useEffect, useRef } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { useAppStore } from '../stores/appStore';
import { useLiveText } from '../stores/liveTextStore';
import {
  createTyper,
  runDictation,
  type DictationEvent,
  type DictationResult,
} from '../lib/dictationSession';
import { chooseRoute, deviceEngine, NO_ENGINE, type Route } from '../lib/engine';
import { localeFor } from '../lib/languages';
import { isMac } from '../lib/platform';
import { transcribeAudio, processWithPrompt } from '../lib/cloud';
import { sounds } from '../lib/sounds';
import { sendToTerminal } from '../lib/terminal';
import { singleLine, withoutControls } from '../lib/liveText';
import { createMatcher, phrasesFor, VOICE_COMMANDS } from '../lib/voiceCommands';
import { voiceSetup } from '../i18n/voice';
import { appLanguage, t } from '../i18n';
import { explain } from '../i18n/nativeErrors';
import { grabCancelKey, TOGGLE_RECORDING_EVENT } from './useGlobalShortcut';

export const RETRY_RECORDING_EVENT = 'voice-prompt:retry-recording';

const DEFAULT_OUTPUT = 'default-translation';

async function pressKeys(pressing: Promise<unknown>) {
  try {
    await pressing;
  } catch (err) {
    // Asked for at the first word, not after minutes of speech that never appeared
    if (err === 'accessibility') {
      invoke('check_accessibility', { prompt: true }).catch(console.error);
    }
    throw err;
  }
}

const typeText = (backspaces: number, text: string) => pressKeys(invoke('type_text', { backspaces, text }));

// Feedback for when the main window is hidden, so a failure here must not stop a dictation
let hudTimer: ReturnType<typeof setTimeout> | undefined;

type HudState = 'listening' | 'processing' | 'done' | 'error';

function updateHud(state: HudState, text: string) {
  const dark = document.documentElement.classList.contains('dark');
  emit('hud-state', { state, text, dark, language: appLanguage() }).catch(console.error);
}

function showHud(state: HudState, text = '') {
  clearTimeout(hudTimer);
  updateHud(state, text);
  invoke('set_hud', { visible: true }).catch(console.error);
  const lingerMs = { listening: 0, processing: 0, done: 4000, error: 6000 }[state];
  if (lingerMs) hudTimer = setTimeout(hideHud, lingerMs);
}

function hideHud() {
  clearTimeout(hudTimer);
  invoke('set_hud', { visible: false }).catch(console.error);
}

function onListening() {
  useAppStore.getState().setRecording(true);
  sounds.start();
  showHud('listening');
}

function onStopping(cancelled: boolean) {
  const { setRecording, setProcessing } = useAppStore.getState();
  setRecording(false);
  setProcessing(true);
  sounds.stop();
  if (!cancelled) showHud('processing', useLiveText.getState());
}

interface Session {
  stopRequested: Promise<void>;
  cancelled: AbortSignal;
  onListening(): void;
  onStopping(): void;
  releaseCancelKey(): void;
}

function createSession(stopRequested: Promise<void>, stop: () => void): Session {
  const cancel = new AbortController();
  let releaseCancelKey = () => {};
  return {
    stopRequested,
    cancelled: cancel.signal,
    onListening() {
      onListening();
      releaseCancelKey = grabCancelKey(() => {
        if (!useAppStore.getState().isRecording) return;
        cancel.abort();
        useLiveText.setState('');
        hideHud();
        stop();
      });
    },
    onStopping() {
      releaseCancelKey();
      onStopping(cancel.signal.aborted);
    },
    releaseCancelKey: () => releaseCancelKey(),
  };
}

function fail(error: unknown) {
  const message = explain(error);
  useAppStore.getState().setError(message);
  sounds.error();
  showHud('error', message);
}

async function pickRoute(): Promise<Route> {
  const { engine, mode, engineStatus, refreshEngineStatus } = useAppStore.getState();
  // Models are downloaded outside the app too, so anything missing is checked again
  const ready =
    engineStatus?.installed && (mode === 'dictate' || engineStatus.translation === 'installed');
  if (engine !== 'cloud' && !ready) await refreshEngineStatus();

  const state = useAppStore.getState();
  return chooseRoute({
    engine,
    mode,
    outputPrompt: state.outputPrompt,
    hasSpeechKey: !!state.apiKeys[state.speechProvider],
    hasTextKey: !!state.apiKeys[state.textProvider],
    language: state.sourceLanguage,
    status: state.engineStatus ?? NO_ENGINE,
  });
}

function voice() {
  const settings = useAppStore.getState();
  if (!settings.voiceCommands) return { matcher: null, phrases: [] };
  const setup = voiceSetup(settings);
  return { matcher: createMatcher(setup), phrases: VOICE_COMMANDS.flatMap(({ command }) => phrasesFor(command, setup)) };
}

function dictateLocally(
  translate: boolean,
  typeAtCursor: boolean,
  { stopRequested, cancelled, onListening, onStopping }: Session
): Promise<DictationResult> {
  const { engine, sourceLanguage, myWords } = useAppStore.getState();
  const { matcher, phrases } = voice();
  return runDictation(
    {
      listen: (handler) =>
        listen<DictationEvent>('dictation', ({ payload }) => handler(payload)),
      start: () => invoke('start_dictation', { engine: deviceEngine(engine), locale: localeFor(sourceLanguage), translate, phrases: [...myWords, ...phrases] }),
      stop: () => invoke('stop_dictation'),
      type: typeText,
      onListening,
      onStopping,
      onLiveText: (text) => {
        useLiveText.setState(text);
        updateHud(useAppStore.getState().isRecording ? 'listening' : 'processing', text);
      },
    },
    // Rust kills a hung engine after 30 s and frees the session with an error event. Giving
    // up before that would make the next dictation fail with "Already dictating".
    { translate, matcher, typeAtCursor, cancelled, eraseOnCancel: isMac, timeoutMs: 35_000 },
    stopRequested
  );
}

function rewrite(text: string, language: string): Promise<string> {
  const { apiKeys, textProvider, outputPrompt, customOutputFormats } = useAppStore.getState();
  const account = { provider: textProvider, apiKey: apiKeys[textProvider] };
  const template = customOutputFormats.find((f) => f.id === outputPrompt);
  return processWithPrompt(text, account, language, outputPrompt, template).then((result) => result.text);
}

async function typeWhole(text: string): Promise<string | null> {
  const typer = createTyper(typeText);
  typer.update(text);
  return typer.flush();
}

async function dictateWithTemplate(typeAtCursor: boolean, session: Session): Promise<DictationResult> {
  const spoken = await dictateLocally(false, false, session);
  if (session.cancelled.aborted || spoken.error || !spoken.source.trim()) return spoken;
  let output: string;
  try {
    output = await rewrite(spoken.source, useAppStore.getState().sourceLanguage);
  } catch (err) {
    return { ...spoken, error: err instanceof Error ? err.message : String(err) };
  }
  const typingError = typeAtCursor && output ? await typeWhole(output) : null;
  return { ...spoken, output, typingError };
}

async function dictateInCloud(
  typeAtCursor: boolean,
  { stopRequested, cancelled, onListening, onStopping }: Session
): Promise<DictationResult> {
  await invoke('start_recording');
  onListening();
  await stopRequested;
  onStopping();
  const wav = await invoke<ArrayBuffer>('stop_recording');
  cancelled.throwIfAborted();
  return processInCloud(new Blob([wav], { type: 'audio/wav' }), typeAtCursor);
}

async function processInCloud(recording: Blob, typeAtCursor: boolean): Promise<DictationResult> {
  const { apiKeys, speechProvider, sourceLanguage, mode, outputPrompt, setFailedRecording } = useAppStore.getState();
  const { matcher } = voice();
  const { text: source, detectedLanguage } = await transcribeAudio(
    recording,
    { provider: speechProvider, apiKey: apiKeys[speechProvider] },
    sourceLanguage
  ).catch((err) => {
    setFailedRecording(recording);
    throw err;
  });

  let output = source;
  try {
    if (!source.trim()) {
      output = '';
    } else if (outputPrompt !== DEFAULT_OUTPUT) {
      output = await rewrite(source, detectedLanguage);
    } else if (mode === 'translate') {
      // Cut the command out first, or its phrase would be translated away
      const match = matcher?.match(source);
      const text = match ? match.rest : source;
      const translated = text && (await rewrite(text, detectedLanguage));
      output = match ? `${match.command.command} ${translated}`.trim() : translated;
    } else if (matcher) {
      output = matcher.apply(source);
    }
  } catch (err) {
    return { source, output: source, error: err instanceof Error ? err.message : String(err), typingError: null };
  }

  const typingError = typeAtCursor && output ? await typeWhole(output) : null;
  return { source, output, error: null, typingError };
}

async function deliver(result: DictationResult) {
  const { source, output, error } = result;
  const { setResult, addToHistory, typeAtCursor, pasteWhenDone, autoPaste, autoSubmit, targetTerminal } =
    useAppStore.getState();

  if (!output.trim()) return fail(error ?? t('error.noSpeech'));

  setResult(source, output);
  addToHistory(source, output);
  // Copy before the done cue, so Cmd+V works the moment it sounds
  // Nobody checks an automatic paste first, so like typed text it must not hold a line break
  const pasting = typeAtCursor && pasteWhenDone;
  await invoke('copy_text', { text: withoutControls(pasting ? singleLine(output) : output) });

  if (error) return fail(t('error.partlyCopied', { error: explain(error) }));

  let { typingError } = result;
  if (pasting) {
    typingError = await pressKeys(invoke('paste')).then(() => null, String);
  } else if (!typeAtCursor && autoPaste && targetTerminal) {
    typingError = await pressKeys(sendToTerminal(output, targetTerminal, autoSubmit)).then(() => null, String);
  }
  if (typingError === 'accessibility') {
    return fail(`${t('error.notInsertedPermission')} ${t('typing.newMacOS')}`);
  }
  if (typingError && typingError !== 'focus-changed') {
    return fail(t('error.notInserted', { error: typingError }));
  }

  sounds.done();
  showHud(
    'done',
    !typingError
      ? output
      : pasteWhenDone
        ? t('error.noPasteTarget')
        : t('error.tookOver')
  );
}

async function dictate(session: Session) {
  const { typeAtCursor, pasteWhenDone, clearCurrent, setRecording, setProcessing } =
    useAppStore.getState();
  // Started from our own window there is no cursor to type at, and a typed space would
  // toggle the recording. Read before the first await, while it is still true.
  const typing = typeAtCursor && !pasteWhenDone && !document.hasFocus();
  clearCurrent();
  try {
    const route = await pickRoute();
    if (route.via === 'none') return fail(t(route.reason));
    const dictating =
      route.via === 'local'
        ? route.rewrite
          ? dictateWithTemplate(typing, session)
          : dictateLocally(route.translate, typing, session)
        : dictateInCloud(typing, session);
    const result = await dictating.finally(session.releaseCancelKey);
    if (!session.cancelled.aborted) await deliver(result);
  } catch (err) {
    if (!session.cancelled.aborted) fail(err);
  } finally {
    setRecording(false);
    setProcessing(false);
    useLiveText.setState('');
  }
}

async function retry(recording: Blob) {
  const { clearCurrent, setProcessing } = useAppStore.getState();
  clearCurrent();
  setProcessing(true);
  showHud('processing');
  try {
    await deliver(await processInCloud(recording, false));
  } catch (err) {
    fail(err);
  } finally {
    setProcessing(false);
  }
}

// Mounted once in App, so the global shortcut works whichever view is open (or none).
// The record button, Space and the global shortcut all dispatch the same event.
export function useDictation() {
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    void useAppStore.getState().refreshEngineStatus();

    const toggle = () => {
      // Set until the result is delivered, so extra presses while processing do nothing
      if (stop.current) return stop.current();
      const stopRequested = new Promise<void>((resolve) => (stop.current = resolve));
      void dictate(createSession(stopRequested, () => stop.current?.())).finally(() => (stop.current = null));
    };
    const retryRecording = () => {
      const { failedRecording } = useAppStore.getState();
      if (stop.current || !failedRecording) return;
      stop.current = () => {};
      void retry(failedRecording).finally(() => (stop.current = null));
    };
    window.addEventListener(TOGGLE_RECORDING_EVENT, toggle);
    window.addEventListener(RETRY_RECORDING_EVENT, retryRecording);
    return () => {
      window.removeEventListener(TOGGLE_RECORDING_EVENT, toggle);
      window.removeEventListener(RETRY_RECORDING_EVENT, retryRecording);
      stop.current?.();
    };
  }, []);
}
