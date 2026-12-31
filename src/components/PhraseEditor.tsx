import { useState } from 'react';
import { useAppStore } from '../stores/appStore';
import { phraseKey, phrasesFor, VOICE_COMMANDS, type VoiceSetup } from '../lib/voiceCommands';
import { t } from '../i18n';
import { useSpeak } from './useSpeak';
import { PlusIcon } from './icons';
import { Button } from './ui';

export default function PhraseEditor({ command, setup }: { command: string; setup: VoiceSetup }) {
  const { phraseEdits, addPhrase, removePhrase, resetPhrases } = useAppStore();
  const [draft, setDraft] = useState('');
  const [taken, setTaken] = useState<string | null>(null);
  const phrases = phrasesFor(command, setup);

  const add = (text: string) => {
    const phrase = text.trim().replace(/^\p{P}+|\p{P}+$/gu, '');
    const key = phraseKey(phrase);
    if (!key) return;
    const owner = VOICE_COMMANDS.find((other) => phrasesFor(other.command, setup).some((known) => phraseKey(known) === key));
    if (owner && owner.command !== command) return setTaken(owner.command);
    if (!owner) addPhrase(command, phrase);
    setTaken(null);
    setDraft('');
  };

  const { phase, error, toggle, stopWhenClosed, blocked } = useSpeak({ onText: add });
  const problem = taken ? t('commands.taken', { command: taken }) : error;

  return (
    <div ref={stopWhenClosed} className="space-y-2 px-3 pb-3">
      <ul className="flex flex-wrap gap-1.5">
        {phrases.map((phrase) => (
          <li key={phrase} className="flex max-w-full items-center rounded-lg bg-ink/[0.07] ps-2.5 text-label font-medium">
            <span dir="auto" className="truncate">{phrase}</span>
            <button
              type="button"
              aria-label={t('commands.remove', { phrase })}
              title={t('commands.remove', { phrase })}
              onClick={() => removePhrase(command, phrase)}
              className="grid h-7 w-7 flex-none place-items-center rounded-lg text-muted transition-colors hover:text-danger"
            >
              <PlusIcon size={13} className="rotate-45" />
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add(draft);
        }}
      >
        <input
          dir="auto"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label={t('commands.newPhrase')}
          placeholder={phase === 'recording' ? t('common.listening') : t('commands.newPhrase')}
          spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-lg bg-well px-2.5 text-body placeholder:text-muted"
        />
        {draft.trim() ? (
          <Button type="submit" variant="primary">{t('commands.add')}</Button>
        ) : (
          <Button onClick={toggle} disabled={!!blocked || phase === 'working'} title={blocked ?? t('commands.sayHint')}>
            {t(phase === 'recording' ? 'common.stop' : 'commands.say')}
          </Button>
        )}
      </form>
      {problem && <p role="alert" className="text-label text-danger">{problem}</p>}
      {phraseEdits[command] && (
        <button type="button" onClick={() => resetPhrases(command)} className="rounded text-label font-medium underline underline-offset-2">
          {t('commands.reset')}
        </button>
      )}
    </div>
  );
}
