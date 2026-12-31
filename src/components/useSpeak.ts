import { useCallback, useRef, useState } from 'react';
import { useAppStore } from '../stores/appStore';
import { PROVIDERS } from '../lib/providers';
import { NO_ENGINE } from '../lib/engine';
import { describeAloud } from '../hooks/describeAloud';
import { t } from '../i18n';
import { explain } from '../i18n/nativeErrors';

interface SpeakOptions {
  rewrites?: boolean;
  onText: (text: string, left: AbortSignal) => void | Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}

export function useSpeak({ rewrites, onText, onBusyChange }: SpeakOptions) {
  const { engine, engineStatus, apiKeys, speechProvider, textProvider } = useAppStore();
  const needed = [...(engine === 'cloud' ? [speechProvider] : []), ...(rewrites ? [textProvider] : [])];
  const missing = needed.find((id) => !apiKeys[id]);
  const noModel = engine === 'local' && !(engineStatus ?? NO_ENGINE).installed;
  const stop = useRef<() => void>();
  const active = useRef(false);
  const leave = useRef(new AbortController());
  const stopWhenClosed = useCallback((row: HTMLElement | null) => {
    if (row) return;
    leave.current.abort();
    stop.current?.();
    onBusyChange?.(false);
  }, [onBusyChange]);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'working'>('idle');
  const [error, setError] = useState<string | null>(null);

  const enter = (next: typeof phase) => {
    setPhase(next);
    onBusyChange?.(next !== 'idle');
  };

  const speak = async () => {
    if (active.current) return;
    active.current = true;
    const left = leave.current.signal;
    const reach = (next: typeof phase) => {
      if (!left.aborted) enter(next);
    };
    setError(null);
    onBusyChange?.(true);
    try {
      const text = await describeAloud(
        () => reach('recording'),
        new Promise<void>((resolve) => (stop.current = resolve)),
        left
      );
      left.throwIfAborted();
      if (!text.trim()) throw new Error(t('describe.nothing'));
      reach('working');
      await onText(text, left);
    } catch (err) {
      if (left.aborted) return;
      setError(explain(err));
    } finally {
      active.current = false;
      reach('idle');
    }
  };

  const toggle = () => {
    if (phase !== 'recording') return void speak();
    enter('working');
    stop.current?.();
  };

  const blocked = missing
    ? t('describe.needsKey', { service: PROVIDERS[missing].name })
    : noModel
      ? t('describe.needsModel')
      : null;

  return { phase, error, toggle, stopWhenClosed, blocked };
}
