import { useAppStore } from '../../stores/appStore';
import { PROVIDERS, SPEECH_PROVIDERS, TEXT_PROVIDERS } from '../../lib/providers';
import { Row, Section } from '../ui';
import ApiKeyField from './ApiKeyField';
import ProviderSelect from './ProviderSelect';
import { t } from '../../i18n';

export default function CloudSection({ focusKey }: { focusKey: boolean }) {
  const { engine, apiKeys, speechProvider, setSpeechProvider, textProvider, setTextProvider } = useAppStore();
  const cloud = engine === 'cloud';
  const inUse = [...new Set(cloud ? [speechProvider, textProvider] : [textProvider])];
  const missing = inUse.find((id) => !apiKeys[id]) ?? inUse[0];

  return (
    <Section title={t('cloud.title')}>
      {cloud && (
        <Row title={t('cloud.speech')} hint={t('cloud.price', { price: PROVIDERS[speechProvider].speech?.price ?? '' })}>
          <ProviderSelect label={t('cloud.speech')} value={speechProvider} options={SPEECH_PROVIDERS} onChange={setSpeechProvider} />
        </Row>
      )}
      <Row
        title={t(cloud ? 'cloud.textAndTemplates' : 'cloud.templates')}
        hint={cloud ? t('cloud.uses', { model: PROVIDERS[textProvider].textModel }) : t('cloud.optional')}
      >
        <ProviderSelect label={t(cloud ? 'cloud.textAndTemplates' : 'cloud.templates')} value={textProvider} options={TEXT_PROVIDERS} onChange={setTextProvider} />
      </Row>
      {inUse.map((id) => (
        <ApiKeyField key={id} provider={id} focused={focusKey && id === missing} />
      ))}
    </Section>
  );
}
