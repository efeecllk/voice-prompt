import { useAppStore } from '../../stores/appStore';
import { PROVIDERS, SPEECH_PROVIDERS, TEXT_PROVIDERS } from '../../lib/providers';
import { Row, Section } from '../ui';
import ApiKeyField from './ApiKeyField';
import ProviderSelect from './ProviderSelect';

export default function CloudSection({ focusKey }: { focusKey: boolean }) {
  const { engine, apiKeys, speechProvider, setSpeechProvider, textProvider, setTextProvider } = useAppStore();
  const cloud = engine === 'cloud';
  const inUse = [...new Set(cloud ? [speechProvider, textProvider] : [textProvider])];
  const missing = inUse.find((id) => !apiKeys[id]) ?? inUse[0];

  return (
    <Section title="AI services">
      {cloud && (
        <Row title="Speech to text" hint={PROVIDERS[speechProvider].speech?.price}>
          <ProviderSelect label="Speech to text" value={speechProvider} options={SPEECH_PROVIDERS} onChange={setSpeechProvider} />
        </Row>
      )}
      <Row
        title={cloud ? 'Translation and templates' : 'Prompt templates'}
        hint={cloud ? `Uses ${PROVIDERS[textProvider].textModel}` : 'Dictation and translation work without this'}
      >
        <ProviderSelect label="Text" value={textProvider} options={TEXT_PROVIDERS} onChange={setTextProvider} />
      </Row>
      {inUse.map((id) => (
        <ApiKeyField key={id} provider={id} focused={focusKey && id === missing} />
      ))}
    </Section>
  );
}
