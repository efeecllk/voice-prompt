/// <reference types="vite/client" />
import { AUTO, matchLanguage } from '../lib/languages';
import type { PhraseEdits, VoicePack, VoiceSetup } from '../lib/voiceCommands';

const files = import.meta.glob<VoicePack>('./voice/*.json', { eager: true, import: 'default' });
const packs = Object.fromEntries(
  Object.entries(files).map(([path, pack]) => [path.slice('./voice/'.length, -'.json'.length), pack])
);

export const VOICE_LANGUAGES = Object.keys(packs);
export const AS_SPOKEN = 'spoken';

export interface VoiceSettings {
  sourceLanguage: string;
  phraseLanguage: string;
  phraseEdits: PhraseEdits;
}

export function voiceSetup({ sourceLanguage, phraseLanguage, phraseEdits }: VoiceSettings): VoiceSetup {
  const language = phraseLanguage === AS_SPOKEN ? sourceLanguage : phraseLanguage;
  const code = matchLanguage(language === AUTO ? navigator.language : language, VOICE_LANGUAGES);
  return { packs: code === 'en' ? [packs.en] : [packs[code], packs.en], english: packs.en, edits: phraseEdits };
}
