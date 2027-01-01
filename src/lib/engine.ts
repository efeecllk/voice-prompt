import { isEnglish, localeFor } from './languages.ts';
import { isMac } from './platform.ts';

export type Engine = 'local' | 'tinyasr' | 'cloud';

export interface EngineStatus {
  supported: boolean;
  installed: boolean;
  translation: 'installed' | 'supported' | 'unsupported';
}

export const DEVICE_ENGINE: Engine = isMac ? 'local' : 'tinyasr';

export const recommendedEngine = (appleSupported: boolean): Engine => (appleSupported ? 'local' : 'tinyasr');

export const deviceEngine = (engine: Engine) => (engine === 'cloud' ? DEVICE_ENGINE : engine);

export const NO_ENGINE: EngineStatus = {
  supported: false,
  installed: false,
  translation: 'unsupported',
};

export interface RouteInput {
  engine: Engine;
  mode: 'dictate' | 'translate';
  outputPrompt: string;
  hasSpeechKey: boolean;
  hasTextKey: boolean;
  language: string;
  status: EngineStatus;
}

export type RouteProblem =
  | 'error.needsKey'
  | 'error.noDevice'
  | 'error.noModel'
  | 'error.templateNeedsKey'
  | 'error.getTranslation'
  | 'error.noTranslation';

export type Route =
  | { via: 'local'; translate: boolean; rewrite: boolean }
  | { via: 'cloud' }
  | { via: 'none'; reason: RouteProblem };

// On-device means the audio stays on the device: when local cannot do the job this gives a
// reason that tells the user what to do next, and never uploads on its own.
export function chooseRoute(input: RouteInput): Route {
  const { engine, mode, outputPrompt, hasSpeechKey, hasTextKey, language, status } = input;
  const none = (reason: RouteProblem): Route => ({ via: 'none', reason });

  const rewrite = outputPrompt !== 'default-translation';
  const locale = engine === 'cloud' ? language : localeFor(language);
  // English speech is already in the target language
  const translate = !rewrite && mode === 'translate' && !isEnglish(locale);

  if (engine === 'cloud') {
    if (hasSpeechKey && (hasTextKey || !(rewrite || translate))) return { via: 'cloud' };
    return none('error.needsKey');
  }
  if (!status.supported) {
    return none('error.noDevice');
  }
  if (!status.installed) {
    return none('error.noModel');
  }
  if (rewrite && !hasTextKey) {
    return none('error.templateNeedsKey');
  }
  if (translate && status.translation !== 'installed') {
    return none(status.translation === 'supported' ? 'error.getTranslation' : 'error.noTranslation');
  }
  return { via: 'local', translate, rewrite };
}

export function modeAfterSetup({ engine, mode, language, status }: Pick<RouteInput, 'engine' | 'mode' | 'language'> & { status: EngineStatus | null }): RouteInput['mode'] {
  if (engine === 'cloud') return 'translate';
  if (!status?.supported || isEnglish(localeFor(language))) return mode;
  return status.translation === 'unsupported' ? 'dictate' : 'translate';
}

// Settings saved before on-device dictation existed have no engine. Those users always got
// English from the cloud, and some send it to a chosen terminal; an update must not change either.
export function upgradeSettings(saved: unknown, onMac: boolean): object {
  if (typeof saved !== 'object' || saved === null) return {};
  if ('engine' in saved) {
    return saved.engine === 'local' && !onMac ? { ...saved, engine: 'tinyasr', mode: 'dictate' } : saved;
  }
  const autoPaste = 'autoPaste' in saved && saved.autoPaste === true;
  return { ...saved, engine: 'cloud', mode: 'translate', typeAtCursor: !autoPaste };
}
