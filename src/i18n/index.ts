/// <reference types="vite/client" />
import { Fragment, createElement, useSyncExternalStore, type ReactNode } from 'react';
import { AUTO, matchLanguage, systemLanguage } from '../lib/languages';
import english from './ui/en.json';

export type MessageKey = keyof typeof english;
type Messages = Record<MessageKey, string>;

const loaders = import.meta.glob<Messages>(['./ui/*.json', '!./ui/en.json'], { import: 'default' });
const pathOf = (code: string) => `./ui/${code}.json`;

export const APP_LANGUAGES = ['en', ...Object.keys(loaders).map((path) => path.slice('./ui/'.length, -'.json'.length))];
export const SYSTEM = 'system';

const RIGHT_TO_LEFT = ['ar', 'fa', 'he', 'ps', 'ur'];

let current = { code: 'en', messages: english as Messages };
let wanted = 'en';
const listeners = new Set<() => void>();

export async function showLanguage(choice: string) {
  const code = choice === SYSTEM ? matchLanguage(navigator.language, APP_LANGUAGES) : choice;
  wanted = code;
  const messages = code === 'en' ? english : await loaders[pathOf(code)]();
  if (wanted !== code) return;
  current = { code, messages: { ...english, ...messages } };
  document.documentElement.lang = code;
  document.documentElement.dir = RIGHT_TO_LEFT.includes(code) ? 'rtl' : 'ltr';
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const appLanguage = () => current.code;
export const useAppLanguage = () => useSyncExternalStore(subscribe, appLanguage);

const keepSlashFirst = (value: string) =>
  value.startsWith('/') && RIGHT_TO_LEFT.includes(current.code) ? `\u2066${value}\u2069` : value;

export function t(key: MessageKey, values: Record<string, string | number> = {}): string {
  return current.messages[key].replace(/\{(\w+)\}/g, (placeholder, name) => keepSlashFirst(String(values[name] ?? placeholder)));
}

export function tx(key: MessageKey, nodes: Record<string, ReactNode>): ReactNode[] {
  return current.messages[key]
    .split(/\{(\w+)\}/)
    .map((part, i) => createElement(Fragment, { key: i }, i % 2 ? nodes[part] : part));
}

export const percent = (value: number) =>
  new Intl.NumberFormat(current.code, { style: 'percent', maximumFractionDigits: 0 }).format(value);

const names = new Map<string, string>();

function displayName(code: string, inLanguage: string): string {
  const key = `${code} ${inLanguage}`;
  const known = names.get(key);
  if (known) return known;
  const tag = code === 'zh' ? 'zh-Hans' : code === 'zh-TW' && inLanguage !== 'yue' ? 'zh-Hant-TW' : code;
  const name = new Intl.DisplayNames([inLanguage, 'en'], { type: 'language', languageDisplay: 'standard' }).of(tag) ?? code;
  const titled = name.charAt(0).toLocaleUpperCase(inLanguage) + name.slice(1);
  names.set(key, titled);
  return titled;
}

export const languageName = (code: string) => displayName(code === AUTO ? systemLanguage() : code, current.code);
export const nativeName = (code: string) => (code === AUTO ? t('language.auto') : displayName(code, code));
export const englishLanguageName = (code: string) => (code === AUTO ? '' : displayName(code, 'en'));
