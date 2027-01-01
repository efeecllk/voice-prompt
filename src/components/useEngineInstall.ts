import { create } from 'zustand';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useAppStore } from '../stores/appStore';
import { explain } from '../i18n/nativeErrors';
import { deviceEngine } from '../lib/engine';
import { localeFor } from '../lib/languages';

interface EngineInstall {
  progress: number | null;
  translationPending: boolean;
  error: string | null;
}

// Shared by every view, so one opened halfway through a download shows it and its outcome
const useInstallState = create<EngineInstall>(() => ({ progress: null, translationPending: false, error: null }));

async function install() {
  const { engine, sourceLanguage, refreshEngineStatus } = useAppStore.getState();
  const set = useInstallState.setState;
  set({ progress: 0, error: null });
  const unlisten = await listen<number>('engine-install', ({ payload }) => set({ progress: payload }));
  try {
    await invoke('install_engine_model', { engine: deviceEngine(engine), locale: localeFor(sourceLanguage) });
    await refreshEngineStatus();
  } catch (err) {
    set({ error: explain(err) });
  } finally {
    unlisten();
    set({ progress: null });
  }
}

async function installTranslation() {
  const { sourceLanguage, refreshEngineStatus } = useAppStore.getState();
  const set = useInstallState.setState;
  set({ translationPending: true, error: null });
  try {
    await invoke('install_translation', { locale: localeFor(sourceLanguage) });
  } catch (err) {
    set({ error: explain(err) });
  } finally {
    await refreshEngineStatus();
    set({ translationPending: false });
  }
}

export function useEngineInstall() {
  return { ...useInstallState(), install, installTranslation };
}
