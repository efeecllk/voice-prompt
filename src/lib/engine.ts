export interface EngineStatus {
  supported: boolean;
  installed: boolean;
  translation: 'installed' | 'supported' | 'unsupported';
}

export const NO_ENGINE: EngineStatus = {
  supported: false,
  installed: false,
  translation: 'unsupported',
};

// The on-device recogniser needs a region, the app only stores a language
const LOCALES: Record<string, string> = {
  tr: 'tr-TR',
  en: 'en-US',
  es: 'es-ES',
  fr: 'fr-FR',
  de: 'de-DE',
  it: 'it-IT',
  pt: 'pt-BR',
  ru: 'ru-RU',
  ja: 'ja-JP',
  ko: 'ko-KR',
  zh: 'zh-CN',
  ar: 'ar-SA',
  hi: 'hi-IN',
  nl: 'nl-NL',
  pl: 'pl-PL',
  sv: 'sv-SE',
  da: 'da-DK',
  no: 'nb-NO',
  fi: 'fi-FI',
  el: 'el-GR',
};

// The on-device recogniser cannot detect the language, so "auto" means the system one
export function localeFor(language: string, systemLocale: string = navigator.language): string {
  if (language !== 'auto') return LOCALES[language] ?? language;
  return LOCALES[systemLocale] ?? systemLocale;
}

export interface RouteInput {
  engine: 'local' | 'cloud';
  mode: 'dictate' | 'translate';
  outputPrompt: string;
  hasSpeechKey: boolean;
  hasTextKey: boolean;
  language: string;
  status: EngineStatus;
}

export type Route =
  | { via: 'local'; translate: boolean; rewrite: boolean }
  | { via: 'cloud' }
  | { via: 'none'; reason: string };

// On-device means the audio stays on the device: when local cannot do the job this gives a
// reason that tells the user what to do next, and never uploads on its own.
export function chooseRoute(input: RouteInput): Route {
  const { engine, mode, outputPrompt, hasSpeechKey, hasTextKey, language, status } = input;
  const none = (reason: string): Route => ({ via: 'none', reason });

  const rewrite = outputPrompt !== 'default-translation';
  const locale = engine === 'cloud' ? language : localeFor(language);
  // English speech is already in the target language
  const translate = !rewrite && mode === 'translate' && !/^en\b/.test(locale);

  if (engine === 'cloud') {
    if (hasSpeechKey && (hasTextKey || !(rewrite || translate))) return { via: 'cloud' };
    return none('Add your API key in Settings, or switch to the on-device engine.');
  }
  if (!status.supported) {
    return none(
      'On-device speech recognition is not available for this system or language. Switch to Cloud in Settings.'
    );
  }
  if (!status.installed) {
    return none('Download the speech model for this language in Settings first.');
  }
  if (rewrite && !hasTextKey) {
    return none('This prompt template needs an API key. Add one in Settings.');
  }
  if (translate && status.translation !== 'installed') {
    return none(
      status.translation === 'supported'
        ? 'Open Voice Prompt from the menu bar and download the translation first. It takes one click.'
        : 'On-device translation is not available for this language. Switch to Cloud in Settings, or switch to dictation.'
    );
  }
  return { via: 'local', translate, rewrite };
}

// Settings saved before on-device dictation existed have no engine. Those users always got
// English from the cloud, and some send it to a chosen terminal; an update must not change either.
export function upgradeSettings(saved: unknown): object {
  if (typeof saved !== 'object' || saved === null) return {};
  if ('engine' in saved) return saved;
  const autoPaste = 'autoPaste' in saved && saved.autoPaste === true;
  return { ...saved, engine: 'cloud', mode: 'translate', typeAtCursor: !autoPaste };
}
