import { useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { useAppStore } from '../stores/appStore';
import { localeFor } from '../lib/engine';

// Progress comes from the event rather than from install(), so a view opened halfway
// through a download shows it too
export function useEngineInstall() {
  const { sourceLanguage, refreshEngineStatus } = useAppStore();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unlisten = listen<number>('engine-install', ({ payload }) => setProgress(payload));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const install = async () => {
    setError(null);
    setProgress(0);
    try {
      await invoke('install_engine_model', { locale: localeFor(sourceLanguage) });
      await refreshEngineStatus();
    } catch (err) {
      setError(String(err));
    } finally {
      setProgress(null);
    }
  };

  return { progress, error, install };
}
