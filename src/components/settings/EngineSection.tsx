import { useAppStore } from '../../stores/appStore';
import LanguageSelect from '../LanguageSelect';
import { useEngineInstall } from '../useEngineInstall';
import { Button, ErrorText, Row, Section, Segmented } from '../ui';
import { languageName, percent, t } from '../../i18n';

const Installed = () => <span className="text-label font-medium text-good">{t('common.installed')}</span>;

export default function EngineSection() {
  const { engine, setEngine, engineStatus, sourceLanguage, isRecording, isProcessing } = useAppStore();
  const { progress, translationPending, error, install, installTranslation } = useEngineInstall();
  const language = languageName(sourceLanguage);

  let model;
  if (!engineStatus) {
    model = <Row title={t('engine.model')} hint={t('common.checking')} />;
  } else if (!engineStatus.supported) {
    model = <Row title={t('engine.model')} hint={t('engine.unavailable', { language })} />;
  } else if (engineStatus.installed) {
    model = <Row title={`${t('engine.model')}: ${language}`} hint={t('common.worksOffline')}><Installed /></Row>;
  } else {
    model = (
      <Row title={`${t('engine.model')}: ${language}`} hint={progress === null ? t('common.notDownloaded') : t('common.downloading', { percent: percent(progress) })}>
        {progress === null ? (
          <Button variant="primary" onClick={install}>{t('common.download')}</Button>
        ) : (
          <progress aria-label={t('panel.modelDownload')} value={progress} className="h-1.5 w-20 accent-ink" />
        )}
      </Row>
    );
  }

  return (
    <Section title={t('engine.title')}>
      <div className="p-2">
        <Segmented
          label={t('engine.title')}
          value={engine}
          onChange={setEngine}
          disabled={isRecording || isProcessing}
          options={[
            { value: 'local', label: t('engine.device') },
            { value: 'cloud', label: t('engine.cloud') },
          ]}
        />
        <p className="px-1 pt-2 text-label text-muted">
          {t(engine === 'local' ? 'engine.deviceHint' : 'engine.cloudHint')}
        </p>
      </div>
      <Row title={t('language.spoken')}>
        <LanguageSelect />
      </Row>
      {engine === 'local' && (
        <>
          {model}
          {error && <ErrorText>{error}</ErrorText>}
          {engineStatus?.supported && (
            <Row
              title={t('engine.translation')}
              hint={
                {
                  installed: t('common.worksOffline'),
                  supported: t(translationPending ? 'common.downloadingSlow' : 'common.notDownloaded'),
                  unsupported: t('engine.noTranslation', { language }),
                }[engineStatus.translation]
              }
            >
              {engineStatus.translation === 'installed' && <Installed />}
              {engineStatus.translation === 'supported' && !translationPending && (
                <Button variant="primary" onClick={installTranslation}>{t('common.download')}</Button>
              )}
            </Row>
          )}
        </>
      )}
    </Section>
  );
}
