import { ReactNode, useState } from 'react';
import { useAppStore } from '../stores/appStore';
import { useAccessibility, useAutostart } from './hooks';
import { useEngineInstall } from './useEngineInstall';
import DictationPanel from './DictationPanel';
import EnginePicker from './EnginePicker';
import LanguageSelect from './LanguageSelect';
import ApiKeyField from './settings/ApiKeyField';
import ProviderSelect from './settings/ProviderSelect';
import { modeAfterSetup } from '../lib/engine';
import { isMac } from '../lib/platform';
import { PROVIDERS, SPEECH_PROVIDERS } from '../lib/providers';
import { CheckIcon, ChevronIcon } from './icons';
import { Button, ErrorText, Row, Shortcut, Toggle } from './ui';
import { languageName, percent, t, tx } from '../i18n';

const STEPS = ['engine', 'permissions', 'try'] as const;

const Done = ({ children }: { children: ReactNode }) => (
  <span className="flex items-center gap-1 text-label font-medium text-good">
    <CheckIcon size={13} /> {children}
  </span>
);

interface OnboardingProps {
  onFinish: () => void;
  onAddKey: () => void;
}

export default function Onboarding({ onFinish, onAddKey }: OnboardingProps) {
  const { engineStatus, sourceLanguage, engine, setEngine, mode, setMode, apiKeys, speechProvider, setSpeechProvider, setTextProvider, shortcut } = useAppStore();
  const { progress, translationPending, error: installError, install, installTranslation } = useEngineInstall();
  const accessibility = useAccessibility();
  const [autostart, setAutostart] = useAutostart();
  const [step, setStep] = useState(0);
  const [choosingEngine, setChoosingEngine] = useState(false);
  const [micGranted, setMicGranted] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const language = languageName(sourceLanguage);

  const allowMic = async () => {
    setMicError(null);
    try {
      // Triggers the macOS microphone prompt the first time
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicGranted(true);
    } catch {
      setMicError(t(isMac ? 'onboarding.micBlockedMac' : 'onboarding.micBlocked'));
    }
  };

  const deviceStatus = engine === 'cloud' ? null : engineStatus;
  const needsService = engine === 'cloud' || deviceStatus?.supported === false;
  const engineReady =
    engine === 'cloud' ? !!apiKeys[speechProvider] : !!deviceStatus?.installed && deviceStatus.translation !== 'supported';
  const ready = [engineReady, micGranted && accessibility.granted, true][step];

  const next = () => {
    if (STEPS[step] === 'engine') setMode(modeAfterSetup({ engine, mode, language: sourceLanguage, status: deviceStatus }));
    if (step === STEPS.length - 1) onFinish();
    else setStep(step + 1);
  };

  const heading = [t('onboarding.title1'), t('onboarding.title2'), t('onboarding.title3')][step];
  const intro = [
    t('onboarding.intro1'),
    t('onboarding.intro2'),
    tx('onboarding.intro3', { shortcut: <Shortcut value={shortcut} /> }),
  ][step];

  return (
    <div className="flex h-full flex-col px-3 pb-3">
      <header className="px-2 pb-5 pt-7">
        <h1 className="text-[26px] font-bold leading-8 tracking-[-0.022em]">{heading}</h1>
        <p className="mt-2 max-w-[32ch] text-title font-normal text-muted">{intro}</p>
      </header>

      <main className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
        {STEPS[step] === 'engine' && (
          <>
            <div className="divide-y divide-line rounded-xl bg-card">
              <Row title={t('onboarding.speak')}>
                <LanguageSelect />
              </Row>
              {engine !== 'cloud' && !deviceStatus && <Row title={t('engine.model')} hint={t('common.checking')} />}
              {deviceStatus?.supported && (
                <Row
                  title={`${t('engine.model')}: ${language}`}
                  hint={
                    deviceStatus.installed
                      ? t('common.worksOffline')
                      : progress === null
                        ? t('onboarding.oneDownload')
                        : t('common.downloading', { percent: percent(progress) })
                  }
                >
                  {deviceStatus.installed ? (
                    <Done>{t('common.ready')}</Done>
                  ) : progress === null ? (
                    <Button variant="primary" onClick={install}>{t('common.download')}</Button>
                  ) : (
                    <progress aria-label={t('panel.modelDownload')} value={progress} className="h-1.5 w-20 accent-ink" />
                  )}
                </Row>
              )}
              {deviceStatus?.supported && deviceStatus.translation !== 'unsupported' && (
                <Row
                  title={t('onboarding.toEnglish', { language })}
                  hint={
                    deviceStatus.translation === 'installed'
                      ? t('common.worksOffline')
                      : translationPending
                        ? t('common.downloadingSlow')
                        : t('onboarding.toEnglishHint')
                  }
                >
                  {deviceStatus.translation === 'installed' ? (
                    <Done>{t('common.ready')}</Done>
                  ) : (
                    !translationPending && <Button variant="primary" onClick={installTranslation}>{t('common.download')}</Button>
                  )}
                </Row>
              )}
              {deviceStatus && !deviceStatus.supported && (
                <Row
                  title={t('onboarding.noDevice')}
                  hint={t(engine === 'tinyasr' ? 'engine.noTranslation' : 'onboarding.noDeviceHint', { language })}
                />
              )}
              {needsService && (
                <>
                  <Row title={t('onboarding.service')} hint={t('cloud.price', { price: PROVIDERS[speechProvider].speech?.price ?? '' })}>
                    <ProviderSelect
                      label={t('onboarding.service')}
                      value={speechProvider}
                      options={SPEECH_PROVIDERS}
                      onChange={(provider) => {
                        setSpeechProvider(provider);
                        setTextProvider(provider);
                      }}
                    />
                  </Row>
                  <ApiKeyField key={speechProvider} provider={speechProvider} onSaved={() => setEngine('cloud')} />
                </>
              )}
              <div>
                <button
                  type="button"
                  aria-expanded={choosingEngine}
                  onClick={() => setChoosingEngine(!choosingEngine)}
                  className="flex h-10 w-full items-center gap-2 px-3 text-label text-muted transition-colors hover:text-ink"
                >
                  <span className="flex-1 text-start">{t('engine.title')}</span>
                  {t(engine === 'cloud' ? 'engine.cloud' : 'engine.device')}
                  <ChevronIcon size={11} className={choosingEngine ? 'rotate-180' : ''} />
                </button>
                {choosingEngine && <EnginePicker />}
              </div>
            </div>
            {installError && <ErrorText>{installError}</ErrorText>}
          </>
        )}

        {STEPS[step] === 'permissions' && (
          <>
            <div className="divide-y divide-line rounded-xl bg-card">
              <Row title={t('onboarding.microphone')} hint={t('onboarding.microphoneHint')}>
                {micGranted ? <Done>{t('common.allowed')}</Done> : <Button variant="primary" onClick={allowMic}>{t('common.allow')}</Button>}
              </Row>
              <Row title={t('onboarding.accessibility')} hint={t('onboarding.accessibilityHint')}>
                {accessibility.granted ? <Done>{t('common.allowed')}</Done> : <Button variant="primary" onClick={accessibility.request}>{t('common.allow')}</Button>}
              </Row>
            </div>
            {!accessibility.granted && <p className="px-3 text-label text-muted">{t('typing.newMacOS')}</p>}
            {micError && <ErrorText>{micError}</ErrorText>}
          </>
        )}

        {STEPS[step] === 'try' && (
          <>
            <DictationPanel onEngineClick={() => setStep(0)} onAddKey={onAddKey} />
            <div className="rounded-xl bg-card">
              <Row title={t('general.login')}>
                <Toggle label={t('general.login')} checked={autostart} onChange={setAutostart} />
              </Row>
            </div>
          </>
        )}
      </main>

      <footer className="flex items-center justify-between ps-2 pt-3">
        <span className="text-label text-muted">{t('onboarding.step', { step: step + 1, total: STEPS.length })}</span>
        <Button
          variant={ready ? 'primary' : 'quiet'}
          className="!px-5 !py-2.5 !text-body"
          onClick={next}
        >
          {t(step === STEPS.length - 1 ? 'onboarding.finish' : ready ? 'onboarding.continue' : 'onboarding.skip')}
        </Button>
      </footer>
    </div>
  );
}
