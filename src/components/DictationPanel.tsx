import { useEffect, ReactNode } from 'react';
import { useAppStore } from '../stores/appStore';
import { useLiveText } from '../stores/liveTextStore';
import { TOGGLE_RECORDING_EVENT } from '../hooks/useGlobalShortcut';
import { MicrophoneIcon, SpinnerIcon, ChipIcon, CloudIcon } from './icons';
import { DEVICE_ENGINE } from '../lib/engine';
import { isMac } from '../lib/platform';
import { PROVIDERS } from '../lib/providers';
import { useEngineInstall } from './useEngineInstall';
import { useRoute, useTemplate } from './hooks';
import { Shortcut } from './ui';
import LanguageSelect from './LanguageSelect';
import Waveform from './Waveform';
import Caret from './Caret';
import { languageName, percent, t, tx, type MessageKey } from '../i18n';

const toggleDictation = () => window.dispatchEvent(new Event(TOGGLE_RECORDING_EVENT));

interface DictationPanelProps {
  onEngineClick: () => void;
  onAddKey: () => void;
}

export default function DictationPanel({ onEngineClick, onAddKey }: DictationPanelProps) {
  const route = useRoute();
  const template = useTemplate();
  const { isRecording, isProcessing, engine, setEngine, engineStatus, apiKeys, speechProvider, textProvider, mode, shortcut, sourceLanguage, typeAtCursor } =
    useAppStore();
  const liveText = useLiveText();
  const { progress, translationPending, error: installError, install, installTranslation } = useEngineInstall();
  const language = languageName(sourceLanguage);

  const useCloud = () => {
    setEngine('cloud');
    if (!apiKeys[speechProvider] || !apiKeys[textProvider]) onAddKey();
  };

  // Anything missing is said here, with the button that fixes it, instead of failing later
  let setup: { text: string; action?: string; onAction?: () => void } | null = null;
  if (route.via === 'none') {
    if (engine === 'cloud') {
      const missing = PROVIDERS[apiKeys[speechProvider] ? textProvider : speechProvider];
      setup = { text: t('panel.needsKey', { service: missing.name }), action: t('common.addKey'), onAction: onAddKey };
    } else if (!engineStatus?.supported) {
      setup = { text: t('panel.noDevice', { language }), action: t('common.useCloud'), onAction: useCloud };
    } else if (!engineStatus.installed) {
      setup =
        progress === null
          ? { text: installError ?? t('panel.getModel', { language }), action: t('common.download'), onAction: install }
          : { text: t('panel.gettingModel', { language, percent: percent(progress) }) };
    } else if (template) {
      setup = { text: t('panel.templateNeedsKey', { service: PROVIDERS[textProvider].name }), action: t('common.addKey'), onAction: onAddKey };
    } else if (engineStatus.translation === 'supported') {
      setup = translationPending
        ? { text: t('panel.gettingTranslation', { language }) }
        : { text: installError ?? t('panel.getTranslation', { language }), action: t('common.download'), onAction: installTranslation };
    } else {
      setup = { text: isMac ? t('panel.noTranslation', { language }) : t('error.noTranslation'), action: t('common.useCloud'), onAction: useCloud };
    }
  }

  const onDevice = engine !== 'cloud';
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

  const landing: [MessageKey, MessageKey] = template
    ? ['panel.landsResultCursor', 'panel.landsResultHere']
    : mode === 'translate'
      ? ['panel.landsEnglishCursor', 'panel.landsEnglishHere']
      : ['panel.landsWordsCursor', 'panel.landsWordsHere'];

  let content: ReactNode;
  if (setup) {
    content = setup.text;
  } else if (liveText && (isRecording || isProcessing)) {
    content = <>{liveText}<Caret blink={false} /></>;
  } else if (isRecording || isProcessing) {
    content = <span className="text-display-muted">{t(isRecording ? 'common.listening' : 'common.finishing')}<Caret /></span>;
  } else {
    content = (
      <>
        {tx('panel.prompt', { shortcut: <Shortcut value={shortcut} className="bg-display-raised text-display-ink" /> })}{' '}
        <span className="text-display-muted">
          {t(landing[typeAtCursor ? 0 : 1])}<Caret />
        </span>
      </>
    );
  }

  return (
    <section aria-label={t('panel.label')} className="on-display flex h-[208px] flex-none flex-col rounded-2xl bg-display text-display-ink">
      <div className="flex items-center justify-between px-2 pt-2">
        <button
          type="button"
          onClick={onEngineClick}
          title={t('panel.changeEngine')}
          className="flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2.5 text-label font-medium text-display-muted transition-colors hover:bg-display-raised hover:text-display-ink"
        >
          {onDevice ? <ChipIcon size={13} /> : <CloudIcon size={13} />}
          {onDevice ? t('engine.device') : PROVIDERS[speechProvider].name}
          {template && <span className="truncate text-display-ink">{template.name}</span>}
        </button>
        {!onDevice && engineStatus?.supported && (
          <button
            type="button"
            onClick={() => setEngine(DEVICE_ENGINE)}
            disabled={isRecording || isProcessing}
            className="me-auto h-7 rounded-lg px-1.5 text-label font-semibold text-amber transition-colors hover:bg-display-raised disabled:opacity-45"
          >
            {t('panel.switchToDevice')}
          </button>
        )}
        <LanguageSelect onDisplay />
      </div>

      {/* Reversed, so a long transcript is clipped at its start and the newest words stay visible */}
      <div className={`mx-[18px] ${setup ? 'mt-1' : 'mt-2'} flex min-h-0 flex-1 flex-col-reverse overflow-hidden`}>
        <p dir={liveText ? 'auto' : undefined} className={`mb-auto font-medium [overflow-wrap:anywhere] ${setup ? 'text-title' : 'text-hero tracking-[-0.012em]'}`}>{content}</p>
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
                aria-label={t('panel.modelDownload')}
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
              aria-label={t(isRecording ? 'panel.stop' : 'panel.start')}
              title={t(isRecording ? 'common.stop' : 'panel.startHint')}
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
        {isRecording ? t('common.listening') : isProcessing ? t('common.finishing') : ''}
      </span>
    </section>
  );
}
