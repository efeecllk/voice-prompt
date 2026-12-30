import { useCallback, useRef, useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { type Account } from '../../lib/cloud';
import { PROVIDERS } from '../../lib/providers';
import { NO_ENGINE } from '../../lib/engine';
import { describeAloud } from '../../hooks/describeAloud';
import { Button, Row } from '../ui';

interface VoiceFillProps<T> {
  generate: (description: string, account: Account) => Promise<T>;
  onGenerated: (result: T) => void;
  onBusyChange: (busy: boolean) => void;
}

// Describe a prompt out loud and the text model writes it
export default function VoiceFill<T>({ generate, onGenerated, onBusyChange }: VoiceFillProps<T>) {
  const { engine, engineStatus, apiKeys, speechProvider, textProvider } = useAppStore();
  const writer = { provider: textProvider, apiKey: apiKeys[textProvider] };
  const needed = engine === 'cloud' ? [speechProvider, textProvider] : [textProvider];
  const missing = needed.find((id) => !apiKeys[id]);
  const noModel = engine === 'local' && !(engineStatus ?? NO_ENGINE).installed;
  const stop = useRef<() => void>();
  const active = useRef(false);
  const leave = useRef(new AbortController());
  const stopWhenClosed = useCallback((row: HTMLDivElement | null) => {
    if (row) return;
    leave.current.abort();
    stop.current?.();
    onBusyChange(false);
  }, [onBusyChange]);
  const [phase, setPhase] = useState<'idle' | 'recording' | 'generating'>('idle');
  const [error, setError] = useState<string | null>(null);

  const enter = (next: typeof phase) => {
    setPhase(next);
    onBusyChange(next !== 'idle');
  };

  const speak = async () => {
    if (active.current) return;
    active.current = true;
    const left = leave.current.signal;
    const reach = (next: typeof phase) => {
      if (!left.aborted) enter(next);
    };
    setError(null);
    onBusyChange(true);
    try {
      const text = await describeAloud(
        () => reach('recording'),
        new Promise<void>((resolve) => (stop.current = resolve)),
        left
      );
      left.throwIfAborted();
      if (!text.trim()) throw new Error("Didn't catch that. Try again.");
      reach('generating');
      const result = await generate(text, writer);
      left.throwIfAborted();
      onGenerated(result);
    } catch (err) {
      if (left.aborted) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      active.current = false;
      reach('idle');
    }
  };

  const toggle = () => {
    if (phase !== 'recording') return void speak();
    enter('generating');
    stop.current?.();
  };

  const hint = missing
    ? `Needs a key for ${PROVIDERS[missing].name}`
    : noModel
      ? 'Set up on-device speech under Speech engine first'
      : { idle: 'Say what it should do and it is written for you', recording: 'Listening', generating: 'Writing it' }[phase];

  return (
    <div ref={stopWhenClosed} className="rounded-xl bg-card">
      <Row title="Describe it out loud" hint={error ? <span role="alert" className="text-danger">{error}</span> : hint}>
        <Button onClick={toggle} disabled={!!missing || noModel || phase === 'generating'}>
          {phase === 'recording' ? 'Stop' : 'Speak'}
        </Button>
      </Row>
    </div>
  );
}
