export interface VoiceCommand {
  command: string;
  label: string;
  description: string;
  phrases: string[];
  heardAs?: string[]; // recogniser mishearings: matched, but not worth showing
  takesText: boolean;
}

// Most useful first. Phrases with takesText fire at the start of any sentence, so they have
// to be distinctive: "bu arada" is not here because Turkish speakers say it all the time.
export const VOICE_COMMANDS: VoiceCommand[] = [
  {
    command: '/btw',
    label: 'Side question',
    description: 'Ask something without interrupting the current task',
    phrases: ['by the way', 'btw'],
    takesText: true,
  },
  {
    command: '/plan',
    label: 'Plan mode',
    description: 'Plan the change before touching any code',
    phrases: ['plan modu', 'plan moduna geç', 'plan mode'],
    takesText: true,
  },
  {
    command: 'ultrathink',
    label: 'Ultrathink',
    description: 'Ask for deeper reasoning on this prompt',
    phrases: ['ultrathink', 'ultra think'],
    heardAs: ['ultra hint'],
    takesText: true,
  },
  {
    command: '/goal',
    label: 'Goal',
    description: 'Keep working until a condition is met',
    phrases: ['hedef koy', 'hedef belirle', 'set a goal', 'set goal'],
    takesText: true,
  },
  {
    command: '/code-review',
    label: 'Code review',
    description: 'Review the current changes for bugs',
    phrases: ['kod incelemesi yap', 'kod incelemesi', 'kodu incele', 'code review', 'review the code'],
    takesText: false,
  },
  {
    command: '/compact',
    label: 'Compact',
    description: 'Summarise the conversation to free up context',
    phrases: ['bağlamı sıkıştır', 'konuşmayı sıkıştır', 'compact the conversation', 'compact conversation'],
    takesText: false,
  },
  {
    command: '/clear',
    label: 'Clear',
    description: 'Start a new conversation with empty context',
    phrases: ['konuşmayı temizle', 'sohbeti temizle', 'clear the conversation', 'clear conversation'],
    takesText: false,
  },
  {
    command: '/simplify',
    label: 'Simplify',
    description: 'Clean up the changed code',
    phrases: ['kodu sadeleştir', 'kodu basitleştir', 'simplify the code', 'simplify code'],
    takesText: false,
  },
  {
    command: '/loop',
    label: 'Loop',
    description: 'Run a prompt repeatedly',
    phrases: ['döngüye al', 'döngü başlat', 'start a loop', 'loop mode'],
    takesText: true,
  },
  {
    command: '/diff',
    label: 'Diff',
    description: 'Show uncommitted changes',
    phrases: ['değişiklikleri göster', 'farkları göster', 'show the diff', 'show diff'],
    takesText: false,
  },
  {
    command: '/rewind',
    label: 'Rewind',
    description: 'Go back to an earlier point',
    phrases: ['geri sar', 'rewind'],
    takesText: false,
  },
  {
    command: '/resume',
    label: 'Resume',
    description: 'Return to a previous conversation',
    phrases: ['önceki konuşmaya dön', 'resume conversation', 'resume session'],
    takesText: false,
  },
  {
    command: '/context',
    label: 'Context',
    description: 'Show what is using the context window',
    phrases: ['bağlamı göster', 'show the context', 'show context'],
    takesText: false,
  },
  {
    command: '/usage',
    label: 'Usage',
    description: 'Show plan limits and usage',
    phrases: ['kullanımı göster', 'kullanım limitim', 'show usage'],
    takesText: false,
  },
  {
    command: '/model',
    label: 'Model',
    description: 'Switch the model',
    phrases: ['modeli değiştir', 'model değiştir', 'change the model', 'change model', 'switch model'],
    takesText: false,
  },
  {
    command: '/effort',
    label: 'Effort',
    description: 'Set how hard the model thinks',
    phrases: ['efor seviyesi', 'eforu değiştir', 'effort level', 'change effort'],
    takesText: false,
  },
  {
    command: '/batch',
    label: 'Batch',
    description: 'Split a large change across parallel agents',
    phrases: ['toplu değişiklik', 'batch change'],
    takesText: true,
  },
  {
    command: '/security-review',
    label: 'Security review',
    description: 'Check the pending changes for vulnerabilities',
    phrases: ['güvenlik incelemesi yap', 'güvenlik incelemesi', 'security review'],
    takesText: false,
  },
  {
    command: '/branch',
    label: 'Branch',
    description: 'Fork the conversation from this point',
    phrases: ['konuşmayı dallandır', 'branch the conversation', 'branch conversation'],
    takesText: false,
  },
  {
    command: '/init',
    label: 'Init',
    description: 'Create a CLAUDE.md for the project',
    phrases: ['claude md oluştur', 'create claude md'],
    takesText: false,
  },
];

// "slash" as the Turkish recogniser writes it: Slash, Flash, Sılaş, Slaş (after folding)
const SLASH = new Set(['slash', 'flash', 'silas', 'slas']);

interface Word {
  text: string;
  end: number;
}

// Folding İ, I, ı and i together is deliberate: the recogniser's casing depends on whether
// it took a word for Turkish or English, so locale-aware lowercasing would miss matches.
function fold(word: string): string {
  return word.toLowerCase().replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');
}

// An apostrophe stays inside its word, so "modu'nda" is not "modu"
function words(text: string): Word[] {
  return Array.from(text.matchAll(/[\p{L}\p{N}\p{M}]+(?:['’][\p{L}\p{N}\p{M}]+)*/gu), (m) => ({
    text: fold(m[0]),
    end: m.index + m[0].length,
  }));
}

const FOLDED = VOICE_COMMANDS.map((command) => ({
  command,
  phrases: [...command.phrases, ...(command.heardAs ?? [])].map((p) => words(p).map((w) => w.text)),
  name: words(command.command).map((w) => w.text),
}));

interface Match {
  command: VoiceCommand;
  rest: string;
}

export function matchVoiceCommand(transcript: string): Match | null {
  if (transcript.trimStart().startsWith('/')) return null;
  const spoken = words(transcript);
  const afterSlash = spoken.length > 0 && SLASH.has(spoken[0].text);

  let best: { command: VoiceCommand; length: number } | null = null;
  const consider = (command: VoiceCommand, phrase: string[], start: number) => {
    const length = start + phrase.length;
    if (spoken.length < length || !phrase.every((w, i) => w === spoken[start + i].text)) return;
    // Without an argument the phrase must be everything that was said
    if (!command.takesText && spoken.length > length) return;
    if (!best || length > best.length) best = { command, length };
  };
  for (const { command, phrases, name } of FOLDED) {
    for (const phrase of phrases) consider(command, phrase, afterSlash ? 1 : 0);
    if (afterSlash) consider(command, name, 1);
  }

  // TypeScript does not see the assignment inside consider()
  const found = best as { command: VoiceCommand; length: number } | null;
  if (!found) return null;
  const rest =
    spoken.length > found.length
      ? transcript
          .slice(spoken[found.length - 1].end)
          .replace(/^[.,:;!?…]*\s*(?:[–—-]\s+)?/, '')
          .trimEnd()
      : '';
  return { command: found.command, rest };
}

const render = (command: VoiceCommand, rest: string) =>
  rest ? `${command.command} ${rest}` : command.command;

export function applyVoiceCommand(transcript: string): string {
  const match = matchVoiceCommand(transcript);
  return match ? render(match.command, match.rest) : transcript;
}

// For text that was translated as a whole, spoken phrase included. Only the source decides
// whether there is a command: "bu arada" also translates to "by the way".
export function applyVoiceCommandTo(source: string, translation: string): string {
  const match = matchVoiceCommand(source);
  if (!match) return translation;
  if (!match.rest) return match.command.command;
  const translated = matchVoiceCommand(translation);
  // A reworded phrase cannot be cut out safely, so keep it rather than lose words
  const rest = translated?.command === match.command ? translated.rest : translation;
  return render(match.command, rest);
}
