import { useAppStore } from '../stores/appStore';
import { AUTO, SPOKEN_LANGUAGES } from '../lib/languages';
import { t } from '../i18n';
import LanguageMenu from './LanguageMenu';

export default function LanguageSelect({ onDisplay = false }: { onDisplay?: boolean }) {
  const { sourceLanguage, setSourceLanguage, isRecording, isProcessing } = useAppStore();
  return (
    <LanguageMenu
      label={t('language.spoken')}
      value={sourceLanguage}
      first={{ code: AUTO, name: t('language.auto') }}
      codes={SPOKEN_LANGUAGES}
      onChange={setSourceLanguage}
      disabled={isRecording || isProcessing}
      onDisplay={onDisplay}
    />
  );
}
