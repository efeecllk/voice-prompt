import { useEffect, useRef } from 'react';
import { listen } from '@tauri-apps/api/event';

// Draws "mic-level" events straight to the DOM: ~20 a second would re-render React for nothing.
// The newest level enters on the right, next to the caret, and older ones move left.
export default function Waveform({ active, bars, className = '' }: { active: boolean; bars: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const els = Array.from(ref.current!.children) as HTMLElement[];
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const levels = els.map(() => 0);

    const draw = () =>
      els.forEach((el, i) => {
        el.style.height = `max(3px, ${levels[i] * 100}%)`;
        el.style.opacity = levels[i] > 0.02 ? '1' : '0.4';
      });
    draw();
    if (!active) return;

    const unlisten = listen<number>('mic-level', ({ payload }) => {
      if (still) {
        // A meter that fills in place instead of a scrolling wave
        levels.forEach((_, i) => (levels[i] = i / levels.length < payload ? 0.4 : 0));
      } else {
        levels.shift();
        levels.push(payload);
      }
      draw();
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, [active, bars]);

  return (
    <div ref={ref} aria-hidden="true" className={`flex items-center justify-between text-amber ${className}`}>
      {Array.from({ length: bars }, (_, i) => (
        <span key={i} className="w-[3px] rounded-full bg-current" />
      ))}
    </div>
  );
}
