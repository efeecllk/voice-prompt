import { useState } from 'react';
import { useAppStore } from '../stores/appStore';
import EntryActions from './EntryActions';
import { ErrorText } from './ui';
import { t } from '../i18n';

export default function ResultCard() {
  const { currentTurkish: source, currentEnglish: english, history } = useAppStore();
  const [error, setError] = useState<string | null>(null);

  const item = history.find((h) => h.turkishText === source && h.englishText === english);
  const rewritten = !!english && !!source && english !== source;

  return (
    <section aria-label={t('result.label')} className="rounded-xl bg-card">
      <p dir="auto" className="max-h-[106px] select-text overflow-y-auto whitespace-pre-wrap px-3 pt-2.5 text-body [overflow-wrap:anywhere]">
        {english || source}
      </p>
      <div className="flex items-center justify-between py-1 ps-3 pe-1.5">
        <h2 className="text-label text-muted">{t('result.latest')}</h2>
        <EntryActions text={english || source} item={item} onError={setError} />
      </div>
      {rewritten && (
        <div className="flex items-start gap-2 border-t border-line py-1.5 ps-3 pe-1.5">
          <p dir="auto" className="max-h-[56px] min-w-0 flex-1 select-text overflow-y-auto py-1.5 text-label text-muted [overflow-wrap:anywhere]">{source}</p>
          <EntryActions text={source} onError={setError} />
        </div>
      )}
      {error && <ErrorText>{error}</ErrorText>}
    </section>
  );
}
