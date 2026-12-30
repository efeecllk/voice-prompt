import { useEffect } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { SUPPORTED_LANGUAGES, useAppStore } from '../../stores/appStore';
import LanguageSelect from '../LanguageSelect';
import { useEngineInstall } from '../useEngineInstall';
import { Button, ErrorText, Row, Section, Segmented } from '../ui';

const Installed = () => <span className="text-label font-medium text-good">Installed</span>;

export default function EngineSection({ onAddKey }: { onAddKey: () => void }) {
  const { engine, setEngine, engineStatus, refreshEngineStatus, sourceLanguage, apiKey, isRecording, isProcessing } = useAppStore();
  const { progress, error, install } = useEngineInstall();
  const language = SUPPORTED_LANGUAGES.find((l) => l.code === sourceLanguage)?.name ?? '';

  // The translation pack is installed in System Settings, so look again on return
  useEffect(() => {
    window.addEventListener('focus', refreshEngineStatus);
    return () => window.removeEventListener('focus', refreshEngineStatus);
  }, [refreshEngineStatus]);

  let model;
  if (!engineStatus) {
    model = <Row title="Speech model" hint="Checking…" />;
  } else if (!engineStatus.supported) {
    model = <Row title="Speech model" hint={`${language} isn't available on this computer. On-device speech needs macOS 26 or later.`} />;
  } else if (engineStatus.installed) {
    model = <Row title={`${language} speech model`} hint="Works offline"><Installed /></Row>;
  } else {
    model = (
      <Row title={`${language} speech model`} hint={progress === null ? 'Not downloaded yet' : `Downloading, ${Math.round(progress * 100)}% done`}>
        {progress === null ? (
          <Button variant="primary" onClick={install}>Download</Button>
        ) : (
          <progress aria-label="Speech model download" value={progress} className="h-1.5 w-20 accent-ink" />
        )}
      </Row>
    );
  }

  return (
    <Section title="Speech engine">
      <div className="p-2">
        <Segmented
          label="Speech engine"
          value={engine}
          onChange={setEngine}
          disabled={isRecording || isProcessing}
          options={[
            { value: 'local', label: 'On-device' },
            { value: 'openai', label: 'OpenAI' },
          ]}
        />
        <p className="px-1 pt-2 text-label text-muted">
          {engine === 'local'
            ? 'Free and private. Your voice stays on this computer, and words appear as you speak.'
            : 'Uses your API key. Your voice is sent to OpenAI, and the text appears when you stop.'}
        </p>
      </div>
      <Row title="Spoken language">
        <LanguageSelect />
      </Row>
      {engine === 'openai' ? (
        <Row title="API key" hint={apiKey ? 'Saved on this computer' : 'Needed before you can speak'}>
          <Button onClick={onAddKey}>{apiKey ? 'Change' : 'Add key'}</Button>
        </Row>
      ) : (
        <>
          {model}
          {error && <ErrorText>{error}</ErrorText>}
          {engineStatus?.supported && (
            <Row
              title="Translation to English"
              hint={
                {
                  installed: 'Works offline',
                  supported: `Download ${language} and English under Translation Languages`,
                  unsupported: `Not available for ${language}`,
                }[engineStatus.translation]
              }
            >
              {engineStatus.translation === 'installed' && <Installed />}
              {engineStatus.translation === 'supported' && (
                <Button onClick={() => invoke('open_translation_settings').catch(console.error)}>Open settings</Button>
              )}
            </Row>
          )}
        </>
      )}
    </Section>
  );
}
