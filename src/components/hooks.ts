import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { disable, enable, isEnabled } from '@tauri-apps/plugin-autostart';
import { useAppStore } from '../stores/appStore';
import { PROMPT_TEMPLATES } from '../prompts';
import { chooseRoute, localeFor, type Route } from '../lib/engine';

// Which button was just pressed, for the short "Copied" / "Sent" confirmation
export function useFlash() {
  const [flashed, setFlashed] = useState<string | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flash = (key: string) => {
    window.clearTimeout(timer.current);
    setFlashed(key);
    timer.current = window.setTimeout(() => setFlashed(null), 1600);
  };
  return [flashed, flash] as const;
}

// macOS silently drops synthetic keystrokes without Accessibility, and sends no event when
// the switch is flipped, so re-check when the user comes back and while they are away in
// System Settings
export function useAccessibility() {
  const [granted, setGranted] = useState(true);

  const check = useCallback((prompt: boolean) => {
    invoke<boolean>('check_accessibility', { prompt }).then(setGranted).catch(console.error);
  }, []);

  useEffect(() => {
    const recheck = () => check(false);
    recheck();
    window.addEventListener('focus', recheck);
    const timer = granted ? undefined : window.setInterval(recheck, 1500);
    return () => {
      window.removeEventListener('focus', recheck);
      window.clearInterval(timer);
    };
  }, [granted, check]);

  return { granted, request: () => check(true) };
}

export function useAutostart() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    isEnabled().then(setEnabled).catch(console.error);
  }, []);
  const toggle = async (next: boolean) => {
    try {
      await (next ? enable() : disable());
      setEnabled(next);
    } catch (err) {
      console.error('Failed to change launch at login:', err);
    }
  };
  return [enabled, toggle] as const;
}

// What the next dictation will do, or why it cannot start
export function useRoute(): Route {
  const { engine, mode, outputPrompt, apiKeys, speechProvider, textProvider, sourceLanguage, engineStatus } = useAppStore();
  return chooseRoute({
    engine,
    mode,
    outputPrompt,
    hasSpeechKey: !!apiKeys[speechProvider],
    hasTextKey: !!apiKeys[textProvider],
    locale: localeFor(sourceLanguage),
    // Assume the best while the first check runs, so no warning flashes by
    status: engineStatus ?? { supported: true, installed: true, translation: 'installed' },
  });
}

// The template rewriting every result, or undefined for normal dictation
export function useTemplate() {
  const { outputPrompt, customOutputFormats } = useAppStore();
  if (outputPrompt === 'default-translation') return undefined;
  return [...PROMPT_TEMPLATES, ...customOutputFormats].find((t) => t.id === outputPrompt);
}
