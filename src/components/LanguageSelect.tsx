import { useAppStore } from '../stores/appStore';
import { AUTO, SPOKEN_LANGUAGES, systemLanguage } from '../lib/languages';
import { t } from '../i18n';
import LanguageMenu from './LanguageMenu';

export default function LanguageSelect({ onDisplay = false }: { onDisplay?: boolean }) {
  const { engine, sourceLanguage, setSourceLanguage, isRecording, isProcessing } = useAppStore();
  return (
    <LanguageMenu
      label={t('language.spoken')}
      value={sourceLanguage}
      first={engine === 'cloud' ? { code: AUTO, name: t('language.auto') } : { code: AUTO, name: t('language.system'), language: systemLanguage() }}
      codes={SPOKEN_LANGUAGES}
      onChange={setSourceLanguage}
      disabled={isRecording || isProcessing}
      onDisplay={onDisplay}
    />
  );
}
