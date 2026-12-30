import { useEffect, ReactNode } from 'react';
import { SUPPORTED_LANGUAGES, useAppStore } from '../stores/appStore';
import { TOGGLE_RECORDING_EVENT } from '../hooks/useGlobalShortcut';
import { MicrophoneIcon, SpinnerIcon, ChipIcon, CloudIcon } from './icons';
import { PROVIDERS } from '../lib/providers';
import { useEngineInstall } from './useEngineInstall';
import { useRoute, useTemplate } from './hooks';
import { Shortcut } from './ui';
import LanguageSelect from './LanguageSelect';
import Waveform from './Waveform';
import Caret from './Caret';

const toggleDictation = () => window.dispatchEvent(new Event(TOGGLE_RECORDING_EVENT));

interface DictationPanelProps {
  onEngineClick: () => void;
  onAddKey: () => void;
}

export default function DictationPanel({ onEngineClick, onAddKey }: DictationPanelProps) {
  const route = useRoute();
  const template = useTemplate();
  const { isRecording, isProcessing, engine, setEngine, engineStatus, apiKeys, speechProvider, textProvider, mode, setMode, liveText, shortcut, sourceLanguage, typeAtCursor } =
    useAppStore();
  const { progress, translationPending, error: installError, install, installTranslation } = useEngineInstall();
  const language = SUPPORTED_LANGUAGES.find((l) => l.code === sourceLanguage)?.name ?? '';

  // Anything missing is said here, with the button that fixes it, instead of failing later
  let setup: { text: string; action?: string; onAction?: () => void } | null = null;
  if (route.via === 'none') {
    if (engine === 'cloud') {
      const missing = PROVIDERS[apiKeys[speechProvider] ? textProvider : speechProvider];
      setup = { text: `${missing.name} needs an API key before you can speak.`, action: 'Add key', onAction: onAddKey };
    } else if (!engineStatus?.supported) {
      setup = {
        text: `On-device speech in ${language} isn't available here. You can use a cloud service with your own key.`,
        action: 'Use the cloud',
        onAction: () => {
          setEngine('cloud');
          if (!apiKeys[speechProvider] || !apiKeys[textProvider]) onAddKey();
        },
      };
    } else if (!engineStatus.installed) {
      setup =
        progress === null
          ? { text: installError ?? `Download the ${language} speech model once, then it works offline.`, action: 'Download', onAction: install }
          : { text: `Downloading the ${language} speech model, ${Math.round(progress * 100)}% done` };
    } else if (template) {
      setup = { text: `This template needs an API key for ${PROVIDERS[textProvider].name}.`, action: 'Add key', onAction: onAddKey };
    } else if (engineStatus.translation === 'supported') {
      setup = translationPending
        ? { text: `Downloading ${language} and English. This can take a few minutes.` }
        : { text: installError ?? `Download ${language} to English once, then it translates offline.`, action: 'Download', onAction: installTranslation };
    } else {
      setup = { text: `This Mac can't translate from ${language}, but it can type what you say.`, action: 'Switch to Dictate', onAction: () => setMode('dictate') };
    }
  }

  const onDevice = engine === 'local';
  const ready = !setup && !isProcessing;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && e.target === document.body && ready) {
        e.preventDefault();
        toggleDictation();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [ready]);

  const landing = template ? 'The result lands' : mode === 'translate' ? 'English lands' : 'Your words land';

  let content: ReactNode;
  if (setup) {
    content = setup.text;
  } else if (liveText && (isRecording || isProcessing)) {
    content = <>{liveText}<Caret blink={false} /></>;
  } else if (isRecording || isProcessing) {
    content = <span className="text-display-muted">{isRecording ? 'Listening' : 'Finishing'}<Caret /></span>;
  } else {
    content = (
      <>
        Press <Shortcut value={shortcut} className="bg-display-raised text-display-ink" /> and speak.{' '}
        <span className="text-display-muted">
          {landing} {typeAtCursor ? 'at your cursor' : 'here'}.<Caret />
        </span>
      </>
    );
  }

  return (
    <section aria-label="Dictation" className="on-display flex h-[208px] flex-none flex-col rounded-2xl bg-display text-display-ink">
      <div className="flex items-center justify-between px-2 pt-2">
        <button
          type="button"
          onClick={onEngineClick}
          title="Change the speech engine"
          className="flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-label font-medium text-display-muted transition-colors hover:bg-display-raised hover:text-display-ink"
        >
          {onDevice ? <ChipIcon size={13} /> : <CloudIcon size={13} />}
          {onDevice ? 'On-device' : PROVIDERS[speechProvider].name}
          {template && <span className="truncate text-display-ink">{template.name}</span>}
        </button>
        {!onDevice && engineStatus?.supported && (
          <button
            type="button"
            onClick={() => setEngine('local')}
            disabled={isRecording || isProcessing}
            className="mr-auto h-7 rounded-lg px-1.5 text-label font-semibold text-amber transition-colors hover:bg-display-raised disabled:opacity-45"
          >
            Switch to on-device
          </button>
        )}
        <LanguageSelect onDisplay />
      </div>

      {/* Reversed, so a long transcript is clipped at its start and the newest words stay visible */}
      <div className="mx-[18px] mt-2 flex min-h-0 flex-1 flex-col-reverse overflow-hidden">
        <p className="mb-auto text-hero font-medium tracking-[-0.012em] [overflow-wrap:anywhere]">{content}</p>
      </div>

      <div className="flex h-[68px] flex-none items-center gap-4 px-[18px] pb-2">
        {setup ? (
          <>
            {setup.action && (
              <button
                type="button"
                onClick={setup.onAction}
                className="h-9 rounded-full bg-amber px-4 text-body font-semibold text-display transition-[filter] hover:brightness-110"
              >
                {setup.action}
              </button>
            )}
            {progress !== null && (
              <div
                role="progressbar"
                aria-label="Speech model download"
                aria-valuenow={Math.round(progress * 100)}
                className="h-1 flex-1 overflow-hidden rounded-full bg-display-raised"
              >
                <div className="h-full rounded-full bg-amber transition-[width]" style={{ width: `${progress * 100}%` }} />
              </div>
            )}
          </>
        ) : (
          <>
            <Waveform active={isRecording} bars={40} className="h-11 flex-1" />
            <button
              type="button"
              onClick={toggleDictation}
              disabled={isProcessing}
              aria-label={isRecording ? 'Stop dictation' : 'Start dictation'}
              title={isRecording ? 'Stop' : 'Start (Space)'}
              className="grid h-[52px] w-[52px] flex-none place-items-center rounded-full bg-amber text-display transition duration-150 hover:brightness-110 active:scale-95 disabled:bg-display-raised disabled:text-display-muted"
            >
              {isProcessing ? (
                <SpinnerIcon size={20} className="animate-spin" />
              ) : isRecording ? (
                <span className="h-[18px] w-[18px] rounded-[5px] bg-current" />
              ) : (
                <MicrophoneIcon size={22} />
              )}
            </button>
          </>
        )}
      </div>
      <span role="status" className="sr-only">
        {isRecording ? 'Listening' : isProcessing ? 'Finishing' : ''}
      </span>
    </section>
  );
}
