import { useAppStore } from '../../stores/appStore';
import { phrasesFor, VOICE_COMMANDS } from '../../lib/voiceCommands';
import { useAccessibility } from '../hooks';
import { Button, Row, Section, Toggle } from '../ui';
import { t } from '../../i18n';
import { voiceSetup } from '../../i18n/voice';

export default function TypingSection({ onCommandsClick }: { onCommandsClick: () => void }) {
  const settings = useAppStore();
  const { typeAtCursor, setTypeAtCursor, pasteWhenDone, setPasteWhenDone, voiceCommands, setVoiceCommands } = settings;
  const setup = voiceSetup(settings);
  const example = VOICE_COMMANDS.find(({ command }) => phrasesFor(command, setup).length > 0);
  const accessibility = useAccessibility();

  return (
    <Section title={t('typing.title')}>
      <Row title={t('typing.cursor')} hint={t('typing.cursorHint')}>
        <Toggle label={t('typing.cursor')} checked={typeAtCursor} onChange={setTypeAtCursor} />
      </Row>
      {typeAtCursor && (
        <Row title={t('typing.paste')} hint={t('typing.pasteHint')}>
          <Toggle label={t('typing.paste')} checked={pasteWhenDone} onChange={setPasteWhenDone} />
        </Row>
      )}
      <Row
        title={t('typing.accessibility')}
        hint={accessibility.granted ? t('typing.granted') : <>{t('typing.blocked')}<br />{t('typing.newMacOS')}</>}
      >
        {accessibility.granted ? (
          <span className="text-label font-medium text-good">{t('common.allowed')}</span>
        ) : (
          <Button variant="primary" onClick={accessibility.request}>{t('common.allow')}</Button>
        )}
      </Row>
      <Row
        title={t('commands.title')}
        hint={
          <>
            {example && t('typing.commandsHint', { phrase: phrasesFor(example.command, setup)[0], command: example.command })}{' '}
            <button type="button" onClick={onCommandsClick} className="font-medium text-ink underline underline-offset-2">{t('typing.seeAll')}</button>
          </>
        }
      >
        <Toggle label={t('commands.title')} checked={voiceCommands} onChange={setVoiceCommands} />
      </Row>
    </Section>
  );
}
