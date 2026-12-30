import { ReactNode, useState } from 'react';
import { SUPPORTED_LANGUAGES, useAppStore } from '../stores/appStore';
import { useAccessibility, useAutostart } from './hooks';
import { useEngineInstall } from './useEngineInstall';
import Caret from './Caret';
import Waveform from './Waveform';
import DictationPanel from './DictationPanel';
import LanguageSelect from './LanguageSelect';
import ApiKeyField from './settings/ApiKeyField';
import ProviderSelect from './settings/ProviderSelect';
import { PROVIDERS, SPEECH_PROVIDERS } from '../lib/providers';
import { CheckIcon } from './icons';
import { Button, ErrorText, Row, Shortcut, Toggle, isMac } from './ui';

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
  const { engineStatus, sourceLanguage, engine, setEngine, apiKeys, speechProvider, setSpeechProvider, setTextProvider, shortcut } = useAppStore();
  const { progress, translationPending, error: installError, install, installTranslation } = useEngineInstall();
  const accessibility = useAccessibility();
  const [autostart, setAutostart] = useAutostart();
  const [step, setStep] = useState(0);
  const [micGranted, setMicGranted] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const language = SUPPORTED_LANGUAGES.find((l) => l.code === sourceLanguage)?.name ?? '';

  const allowMic = async () => {
    setMicError(null);
    try {
      // Triggers the macOS microphone prompt the first time
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicGranted(true);
    } catch {
      setMicError(
        isMac
          ? 'The microphone is blocked. Turn on Voice Prompt in System Settings, under Privacy & Security, Microphone.'
          : 'The microphone is blocked. Allow it in your system settings, then try again.'
      );
    }
  };

  const engineReady = engineStatus?.supported ? engineStatus.installed && engineStatus.translation !== 'supported' : engine === 'cloud' && !!apiKeys[speechProvider];
  const ready = [engineReady, micGranted && accessibility.granted, true][step];

  const heading = ['Speak, and it types', 'Two permissions', 'Try it'][step];
  const intro = [
    'Voice Prompt turns your voice into text wherever you type. Pick the language you speak.',
    'It needs to hear you, and to type for you in other apps.',
    <>Press the microphone and say something. After this, <Shortcut value={shortcut} /> does the same in any app.</>,
  ][step];

  return (
    <div className="flex h-full flex-col px-3 pb-3">
      <header className="px-2 pb-5 pt-7">
        {step === 0 && (
          <div aria-hidden="true" className="-mx-2 -mt-4 mb-6 rounded-2xl bg-display px-[18px] pb-4 pt-5 text-display-ink">
            <p className="text-hero font-medium tracking-[-0.012em]">Your words land at your cursor.<Caret /></p>
            <Waveform active={false} bars={52} className="mt-10 h-6" />
          </div>
        )}
        <h1 className="text-[26px] font-bold leading-8 tracking-[-0.022em]">{heading}</h1>
        <p className="mt-2 max-w-[32ch] text-title font-normal text-muted">{intro}</p>
      </header>

      <main className="min-h-0 flex-1 space-y-2.5 overflow-y-auto">
        {STEPS[step] === 'engine' && (
          <>
            <div className="divide-y divide-line rounded-xl bg-card">
              <Row title="I speak">
                <LanguageSelect />
              </Row>
              {!engineStatus && <Row title="Speech model" hint="Checking…" />}
              {engineStatus?.supported && (
                <Row
                  title={`${language} speech model`}
                  hint={
                    engineStatus.installed
                      ? 'Works offline'
                      : progress === null
                        ? 'One download, then it works offline'
                        : `Downloading, ${Math.round(progress * 100)}% done`
                  }
                >
                  {engineStatus.installed ? (
                    <Done>Ready</Done>
                  ) : progress === null ? (
                    <Button variant="primary" onClick={install}>Download</Button>
                  ) : (
                    <progress aria-label="Speech model download" value={progress} className="h-1.5 w-20 accent-ink" />
                  )}
                </Row>
              )}
              {engineStatus?.supported && engineStatus.translation !== 'unsupported' && (
                <Row
                  title={`${language} to English`}
                  hint={
                    engineStatus.translation === 'installed'
                      ? 'Works offline'
                      : translationPending
                        ? 'Downloading, this can take a few minutes'
                        : 'Speak your language, get English'
                  }
                >
                  {engineStatus.translation === 'installed' ? (
                    <Done>Ready</Done>
                  ) : (
                    !translationPending && <Button variant="primary" onClick={installTranslation}>Download</Button>
                  )}
                </Row>
              )}
              {engineStatus && !engineStatus.supported && (
                <>
                  <Row
                    title="On-device speech isn't available"
                    hint={`${language} needs macOS 26 or later. You can use your own API key instead.`}
                  />
                  <Row title="Service" hint={PROVIDERS[speechProvider].speech?.price}>
                    <ProviderSelect
                      label="Service"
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
            </div>
            {installError && <ErrorText>{installError}</ErrorText>}
          </>
        )}

        {STEPS[step] === 'permissions' && (
          <>
            <div className="divide-y divide-line rounded-xl bg-card">
              <Row title="Microphone" hint="Only on while you're dictating">
                {micGranted ? <Done>Allowed</Done> : <Button variant="primary" onClick={allowMic}>Allow</Button>}
              </Row>
              <Row title="Accessibility" hint="Lets it type at your cursor">
                {accessibility.granted ? <Done>Allowed</Done> : <Button variant="primary" onClick={accessibility.request}>Allow</Button>}
              </Row>
            </div>
            {micError && <ErrorText>{micError}</ErrorText>}
          </>
        )}

        {STEPS[step] === 'try' && (
          <>
            <DictationPanel onEngineClick={() => setStep(0)} onAddKey={onAddKey} />
            <div className="rounded-xl bg-card">
              <Row title="Launch at login">
                <Toggle label="Launch at login" checked={autostart} onChange={setAutostart} />
              </Row>
            </div>
          </>
        )}
      </main>

      <footer className="flex items-center justify-between pl-2 pt-3">
        <span className="text-label text-muted">Step {step + 1} of {STEPS.length}</span>
        <Button
          variant={ready ? 'primary' : 'quiet'}
          className="!px-5 !py-2.5 !text-body"
          onClick={() => (step === STEPS.length - 1 ? onFinish() : setStep(step + 1))}
        >
          {step === STEPS.length - 1 ? 'Start using it' : ready ? 'Continue' : 'Skip for now'}
        </Button>
      </footer>
    </div>
  );
}
