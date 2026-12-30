import { useEffect, useState } from 'react';
import { listen } from '@tauri-apps/api/event';
import Waveform from './Waveform';
import Caret from './Caret';
import { CheckIcon, SpinnerIcon } from './icons';

interface HudState {
  state: 'listening' | 'processing' | 'done' | 'error';
  text: string;
}

const LABELS: Record<HudState['state'], string> = {
  listening: 'Listening',
  processing: 'Finishing',
  done: 'Done',
  error: 'Something went wrong',
};

// Rendered alone in the "hud" window, from events only: that window has no app state
export default function Hud() {
  const [{ state, text }, setHud] = useState<HudState>({ state: 'listening', text: '' });

  useEffect(() => {
    const unlisten = listen<HudState>('hud-state', ({ payload }) => setHud(payload));
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const listening = state === 'listening';

  return (
    <div className="flex h-screen items-center px-3">
      <div className="flex h-12 w-full min-w-0 items-center gap-3 rounded-full bg-display pl-4 pr-5 text-display-ink ring-1 ring-inset ring-display-ink/15">
        <span className={`flex flex-none justify-center text-amber ${listening ? 'w-11' : 'w-5'}`}>
          {listening && <Waveform active bars={8} className="h-6 w-full" />}
          {state === 'processing' && <SpinnerIcon size={18} className="animate-spin" />}
          {state === 'done' && <CheckIcon size={18} />}
          {state === 'error' && <span className="text-title font-bold">!</span>}
        </span>
        <span className="sr-only" role="status">{LABELS[state]}</span>
        {!text ? (
          <p className="text-body font-medium text-display-muted">{LABELS[state]}</p>
        ) : state === 'error' ? (
          <p className="line-clamp-2 min-w-0 flex-1 text-label font-medium">{text}</p>
        ) : (
          // Reversed, so text too long for the pill is clipped at its start and the newest
          // words stay visible
          <p className="flex min-w-0 flex-1 flex-row-reverse overflow-hidden whitespace-nowrap text-body font-medium">
            <span className="mr-auto flex-none">
              {text}
              {listening && <Caret blink={false} />}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
