import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { transcribeAudio } from '../lib/cloud';
import { runDictation, type DictationEvent } from '../lib/dictationSession';
import { deviceEngine } from '../lib/engine';
import { localeFor } from '../lib/languages';
import { useAppStore } from '../stores/appStore';

async function hearOnDevice(onListening: () => void, stopRequested: Promise<void>): Promise<string> {
  const { engine, sourceLanguage, myWords } = useAppStore.getState();
  const nothing = () => {};
  const { source, error } = await runDictation(
    {
      listen: (handler) => listen<DictationEvent>('dictation', ({ payload }) => handler(payload)),
      start: () => invoke('start_dictation', { engine: deviceEngine(engine), locale: localeFor(sourceLanguage), translate: false, phrases: myWords }),
      stop: () => invoke('stop_dictation'),
      type: async () => {},
      onListening,
      onStopping: nothing,
      onLiveText: nothing,
    },
    { translate: false, matcher: null, typeAtCursor: false, timeoutMs: 35_000 },
    stopRequested
  );
  if (error) throw new Error(error);
  return source;
}

async function hearInCloud(onListening: () => void, stopRequested: Promise<void>, left: AbortSignal): Promise<string> {
  const { apiKeys, speechProvider, sourceLanguage } = useAppStore.getState();
  await invoke('start_recording');
  onListening();
  await stopRequested;
  const wav = await invoke<ArrayBuffer>('stop_recording');
  left.throwIfAborted();
  const account = { provider: speechProvider, apiKey: apiKeys[speechProvider] };
  return (await transcribeAudio(new Blob([wav], { type: 'audio/wav' }), account, sourceLanguage)).text;
}

export function describeAloud(onListening: () => void, stopRequested: Promise<void>, left: AbortSignal): Promise<string> {
  const hear = useAppStore.getState().engine === 'cloud' ? hearInCloud : hearOnDevice;
  return hear(onListening, stopRequested, left);
}
