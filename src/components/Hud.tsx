import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import Waveform from './Waveform';
import Caret from './Caret';
import { IconButton } from './ui';
import { CheckIcon, SettingsIcon, SpinnerIcon } from './icons';

interface HudState {
  state: 'listening' | 'processing' | 'done' | 'error';
  text: string;
  dark?: boolean;
}

const LABELS: Record<HudState['state'], string> = {
  listening: 'Listening',
  processing: 'Finishing',
  done: 'Done',
  error: 'Something went wrong',
};

// Rendered alone in the "hud" window, from events only: that window has no app state.
// The card grows with the text up to a limit and scrolls after that.
export default function Hud() {
  const [{ state, text, dark }, setHud] = useState<HudState>({ state: 'listening', text: '' });
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  // Follow the newest words until the user scrolls up to read
  const following = useRef(true);

  useEffect(() => {
    const unlisten = listen<HudState>('hud-state', ({ payload }) => {
      if (!payload.text) following.current = true;
      setHud(payload);
    });
    // The window follows the card, so it never covers more of the screen than it shows
    const observer = new ResizeObserver(() => {
      invoke('resize_hud', { height: root.current!.offsetHeight }).catch(console.error);
    });
    observer.observe(root.current!);
    return () => {
      unlisten.then((stop) => stop());
      observer.disconnect();
    };
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [text]);

  const listening = state === 'listening';

  return (
    <div ref={root} className={`p-2.5 ${dark ? 'light-display' : ''}`}>
      <div className="rounded-[22px] bg-display px-4 py-3 text-display-ink ring-1 ring-inset ring-display-ink/15">
        <div className="flex h-6 items-center gap-3">
          {listening && <Waveform active bars={14} className="h-5 w-20 flex-none" />}
          {state === 'processing' && <SpinnerIcon size={16} className="flex-none animate-spin text-amber" />}
          {state === 'done' && <CheckIcon size={16} className="flex-none text-amber" />}
          {state === 'error' && <span className="flex-none text-title font-bold text-amber">!</span>}
          <p role="status" className="text-body font-semibold">{LABELS[state]}</p>
          {/* Not while dictating: opening a window then would take the cursor away */}
          {(state === 'done' || state === 'error') && (
            <IconButton
              label="Settings"
              onClick={() => invoke('open_settings').catch(console.error)}
              className="-mr-1.5 ml-auto text-display-muted hover:bg-display-raised hover:text-display-ink"
            >
              <SettingsIcon size={15} />
            </IconButton>
          )}
        </div>
        {text && (
          <div
            ref={scroller}
            onScroll={(e) => {
              const el = e.currentTarget;
              following.current = el.scrollHeight - el.scrollTop - el.clientHeight < 12;
            }}
            className="mt-2 max-h-[220px] overflow-y-auto overscroll-contain"
          >
            <p className="whitespace-pre-wrap break-words text-body font-medium">
              {text}
              {listening && <Caret blink={false} />}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
