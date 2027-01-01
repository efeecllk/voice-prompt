import { useAppStore } from '../stores/appStore';
import { VOICE_COMMANDS } from '../lib/voiceCommands';
import { RETRY_RECORDING_EVENT } from '../hooks/useDictation';
import { useAccessibility, useRoute, useTemplate } from './hooks';
import DictationPanel from './DictationPanel';
import ResultCard from './ResultCard';
import History from './History';
import { AppLogoIcon, ChevronIcon, SettingsIcon } from './icons';
import IconButton from './IconButton';
import { Button, ErrorText, Notice, Segmented } from './ui';
import { t } from '../i18n';

const retryRecording = () => window.dispatchEvent(new Event(RETRY_RECORDING_EVENT));

interface MainViewProps {
  onSettingsClick: () => void;
  onAddKey: () => void;
  onCommandsClick: () => void;
}

export default function MainView({ onSettingsClick, onAddKey, onCommandsClick }: MainViewProps) {
  const {
    mode, setMode, isRecording, isProcessing, currentTurkish, currentEnglish, error, typeAtCursor,
    setOutputPrompt, failedRecording,
  } = useAppStore();
  const accessibility = useAccessibility();
  const template = useTemplate();
  const route = useRoute();
  const canRetry = failedRecording && route.via === 'cloud';

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 flex-none items-center justify-between ps-4 pe-2.5">
        <div className="flex items-center gap-2">
          <AppLogoIcon size={18} />
          <h1 className="text-body font-semibold">Voice Prompt</h1>
        </div>
        <IconButton label={t('common.settings')} onClick={onSettingsClick}>
          <SettingsIcon size={16} />
        </IconButton>
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-2.5 px-3">
        <DictationPanel onEngineClick={onSettingsClick} onAddKey={onAddKey} />

        {template ? (
          // A template replaces both modes, so it takes their place
          <Notice action={<Button onClick={() => setOutputPrompt('default-translation')}>{t('main.turnOff')}</Button>}>
            {t('main.templateActive', { template: template.name })}
          </Notice>
        ) : (
          <Segmented
            label={t('mode.label')}
            value={mode}
            onChange={setMode}
            disabled={isRecording || isProcessing}
            options={[
              { value: 'translate', label: t('mode.translate') },
              { value: 'dictate', label: t('mode.dictate') },
            ]}
          />
        )}

        <div className="-mx-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 pb-3">
          {error && (
            <ErrorText action={canRetry && <Button onClick={retryRecording}>{t('common.tryAgain')}</Button>}>{error}</ErrorText>
          )}

          {typeAtCursor && !accessibility.granted && (
            <Notice action={<Button onClick={accessibility.request}>{t('common.allow')}</Button>}>
              {t('main.needsPermission')} {t('typing.newMacOS')}
            </Notice>
          )}

          {(currentTurkish || currentEnglish) && <ResultCard />}

          <button
            type="button"
            onClick={onCommandsClick}
            className="flex h-10 w-full items-center gap-2 rounded-xl bg-card px-3 transition-colors hover:bg-card/70"
          >
            <span className="flex-none text-body font-medium">{t('commands.title')}</span>
            <span className="flex min-w-0 flex-1 justify-end gap-2.5 overflow-hidden font-mono text-label text-amber-ink">
              {VOICE_COMMANDS.slice(0, 3).map((c) => (
                <span key={c.command} dir="ltr">{c.command}</span>
              ))}
            </span>
            <ChevronIcon size={12} className="flex-none -rotate-90 text-muted rtl:rotate-90" />
          </button>

          <History />
        </div>
      </main>
    </div>
  );
}
