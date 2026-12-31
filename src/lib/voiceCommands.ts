export interface VoiceCommand {
  command: string;
  takesText: boolean;
}

export const VOICE_COMMANDS: VoiceCommand[] = [
  { command: '/btw', takesText: true },
  { command: '/plan', takesText: true },
  { command: 'ultrathink', takesText: true },
  { command: '/goal', takesText: true },
  { command: '/code-review', takesText: false },
  { command: '/compact', takesText: false },
  { command: '/clear', takesText: false },
  { command: '/simplify', takesText: false },
  { command: '/loop', takesText: true },
  { command: '/diff', takesText: false },
  { command: '/rewind', takesText: false },
  { command: '/resume', takesText: false },
  { command: '/context', takesText: false },
  { command: '/usage', takesText: false },
  { command: '/model', takesText: false },
  { command: '/effort', takesText: false },
  { command: '/batch', takesText: true },
  { command: '/security-review', takesText: false },
  { command: '/branch', takesText: false },
  { command: '/init', takesText: false },
];

export interface VoicePack {
  slash: string[];
  commands: Record<string, { phrases: string[]; heardAs?: string[] }>;
}

export type PhraseEdits = Record<string, { added: string[]; removed: string[] }>;

export interface VoiceSetup {
  packs: VoicePack[];
  english: VoicePack;
  edits: PhraseEdits;
}

interface Word {
  text: string;
  end: number;
}

const UNHEARD = '\\u200C\\u200D՛՜՞';
const APOSTROPHES = "'’‘ʻʼ";
const UNSPACED =
  '(?=\\p{L})[\\p{scx=Han}\\p{scx=Hiragana}\\p{scx=Katakana}\\p{scx=Thai}\\p{scx=Lao}\\p{scx=Khmer}\\p{scx=Myanmar}]';
const LETTERS = `(?:(?!${UNSPACED})[\\p{L}\\p{N}\\p{M}${UNHEARD}])+`;
const WORD = new RegExp(`${UNSPACED}\\p{M}*|${LETTERS}(?:[${APOSTROPHES}]${LETTERS})*`, 'gu');
const ACCENTS = /([\p{scx=Latin}\p{scx=Greek}\p{scx=Cyrillic}\p{scx=Arabic}\p{scx=Hebrew}])\p{M}+/gu;

function fold(word: string): string {
  return word
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(new RegExp(`[${APOSTROPHES}]`, 'g'), "'")
    .replace(new RegExp(`[${UNHEARD}]`, 'g'), '')
    .normalize('NFKD')
    .replace(ACCENTS, '$1');
}

function words(text: string): Word[] {
  return Array.from(text.matchAll(WORD), (m) => ({ text: fold(m[0]), end: m.index + m[0].length }));
}

const tokens = (phrase: string) => words(phrase).map((w) => w.text);

export const phraseKey = (phrase: string) => tokens(phrase).join(' ');

export function phrasesFor(command: string, { packs, edits }: Pick<VoiceSetup, 'packs' | 'edits'>): string[] {
  const { added = [], removed = [] } = edits[command] ?? {};
  const kept = packs.flatMap((pack) => pack.commands[command]?.phrases ?? []).filter((p) => !removed.includes(phraseKey(p)));
  const seen = new Set<string>();
  return [...added, ...kept].filter((phrase) => {
    const key = phraseKey(phrase);
    return !!key && !seen.has(key) && !!seen.add(key);
  });
}

function misheard(command: string, { packs, edits }: VoiceSetup): string[] {
  const removed = edits[command]?.removed ?? [];
  return packs
    .map((pack) => pack.commands[command])
    .filter((entry) => entry?.phrases.some((phrase) => !removed.includes(phraseKey(phrase))))
    .flatMap((entry) => entry.heardAs ?? []);
}

export interface Match {
  command: VoiceCommand;
  rest: string;
}

const begins = (spoken: Word[], phrase: string[], start: number) =>
  phrase.length > 0 && phrase.every((word, i) => word === spoken[start + i]?.text);

function createMatch(setup: VoiceSetup) {
  const slashes = setup.packs.flatMap((pack) => pack.slash.map(tokens));
  const table = VOICE_COMMANDS.map((command) => ({
    command,
    phrases: [...phrasesFor(command.command, setup), ...misheard(command.command, setup)].map(tokens),
    name: tokens(command.command),
  }));

  return (transcript: string): Match | null => {
    if (transcript.trimStart().startsWith('/')) return null;
    const spoken = words(transcript);
    const afterSlash = Math.max(0, ...slashes.filter((slash) => begins(spoken, slash, 0)).map((slash) => slash.length));

    const found = table
      .flatMap(({ command, phrases, name }) =>
        [...phrases, ...(afterSlash ? [name] : [])]
          .filter((phrase) => begins(spoken, phrase, afterSlash))
          .map((phrase) => ({ command, length: afterSlash + phrase.length }))
      )
      .filter(({ command, length }) => command.takesText || spoken.length === length)
      .reduce<{ command: VoiceCommand; length: number } | null>(
        (best, next) => (best && best.length >= next.length ? best : next),
        null
      );
    if (!found) return null;

    const rest =
      spoken.length > found.length
        ? transcript
            .slice(spoken[found.length - 1].end)
            .replace(/^[.,:;!?…。、，：；！？،؛؟।՝։።፣፤፥፦၊။។៕៖]*\s*(?:[–—-]\s+)?/, '')
            .trimEnd()
        : '';
    return { command: found.command, rest };
  };
}

const render = ({ command }: VoiceCommand, rest: string) => (rest ? `${command} ${rest}` : command);

export interface VoiceMatcher {
  match(transcript: string): Match | null;
  apply(transcript: string): string;
  applyTo(source: string, translation: string): string;
}

export function createMatcher(setup: VoiceSetup): VoiceMatcher {
  const match = createMatch(setup);
  const matchEnglish = createMatch({ packs: [setup.english], english: setup.english, edits: {} });

  return {
    match,
    apply(transcript) {
      const found = match(transcript);
      return found ? render(found.command, found.rest) : transcript;
    },
    applyTo(source, translation) {
      const found = match(source);
      if (!found) return translation;
      if (!found.rest) return found.command.command;
      const translated = matchEnglish(translation);
      return render(found.command, translated?.command === found.command ? translated.rest : translation);
    },
  };
}
