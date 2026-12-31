import { useState } from 'react';
import { useAppStore } from '../stores/appStore';
import { phrasesFor, VOICE_COMMANDS } from '../lib/voiceCommands';
import { t, type MessageKey } from '../i18n';
import { AS_SPOKEN, VOICE_LANGUAGES, voiceSetup } from '../i18n/voice';
import LanguageMenu from './LanguageMenu';
import PhraseEditor from './PhraseEditor';
import { Row, Toggle, ViewHeader } from './ui';

const describe = (command: string) => t(`command.${command.replace('/', '')}` as MessageKey);

export default function CommandsView({ onBack }: { onBack: () => void }) {
  const settings = useAppStore();
  const { voiceCommands, setVoiceCommands, phraseLanguage, setPhraseLanguage } = settings;
  const setup = voiceSetup(settings);
  const [open, setOpen] = useState<string | null>(null);

  return (
    <div className="flex h-full flex-col">
      <ViewHeader title={t('commands.title')} onBack={onBack}>
        <div className="pe-1.5">
          <Toggle label={t('commands.title')} checked={voiceCommands} onChange={setVoiceCommands} />
        </div>
      </ViewHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <p className="px-1 pb-3 text-body text-muted">{t(voiceCommands ? 'commands.intro' : 'commands.off')}</p>
        <div className={voiceCommands ? '' : 'opacity-60'}>
          <div className="mb-2.5 rounded-xl bg-card">
            <Row title={t('commands.language')} hint={t('commands.languageHint')}>
              <LanguageMenu
                label={t('commands.language')}
                value={phraseLanguage}
                first={{ code: AS_SPOKEN, name: t('commands.sameAsSpoken') }}
                codes={VOICE_LANGUAGES}
                onChange={setPhraseLanguage}
              />
            </Row>
          </div>
          <ul className="divide-y divide-line rounded-xl bg-card">
            {VOICE_COMMANDS.map(({ command, takesText }) => {
              const [main, ...others] = phrasesFor(command, setup);
              const expanded = open === command;
              return (
                <li key={command}>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    title={t('commands.edit', { command })}
                    onClick={() => setOpen(expanded ? null : command)}
                    className="block w-full rounded-xl px-3 py-2.5 text-start transition-colors hover:bg-ink/[0.04]"
                  >
                    <span className="flex items-baseline justify-between gap-3">
                      <span dir="auto" className="min-w-0 text-title font-medium [overflow-wrap:anywhere]">{main ?? '–'}</span>
                      <span dir="ltr" className="flex-none font-mono text-body font-semibold text-amber-ink">
                        {command}
                        {takesText && <span className="font-normal text-muted"> …</span>}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-label text-muted">{main ? describe(command) : t('commands.noPhrases')}</span>
                    {!expanded && others.length > 0 && (
                      <span className="mt-0.5 block text-label text-muted">{others.join(' · ')}</span>
                    )}
                  </button>
                  {expanded && <PhraseEditor command={command} setup={setup} />}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}
