import { useState } from 'react';
import { useAppStore } from '../stores/appStore';
import EntryActions from './EntryActions';
import { ErrorText } from './ui';
import { appLanguage, t } from '../i18n';

type Tab = 'recent' | 'favorites';

function timeAgo(timestamp: number): string {
  const minutes = Math.floor((Date.now() - timestamp) / 60_000);
  const format = new Intl.RelativeTimeFormat(appLanguage(), { numeric: 'auto', style: 'short' });
  if (minutes < 1) return format.format(0, 'second');
  if (minutes < 60) return format.format(-minutes, 'minute');
  if (minutes < 60 * 24) return format.format(-Math.floor(minutes / 60), 'hour');
  return format.format(-Math.floor(minutes / (60 * 24)), 'day');
}

export default function History() {
  const { history, clearHistory, currentTurkish, currentEnglish } = useAppStore();
  const [tab, setTab] = useState<Tab>('recent');
  const [error, setError] = useState<string | null>(null);

  if (history.length === 0) return null;

  // The newest result already has its own card above
  const shown = history[0].turkishText === currentTurkish && history[0].englishText === currentEnglish;
  const items = tab === 'recent' ? history.slice(shown ? 1 : 0) : history.filter((item) => item.isFavorite);
  const tabs: [Tab, string][] = [['recent', t('history.recent')], ['favorites', t('history.favorites')]];

  return (
    <section aria-label={t('history.label')}>
      <div className="mb-1 flex items-center gap-3 px-1">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={`rounded py-1 text-label font-semibold transition-colors ${tab === id ? 'text-ink' : 'text-muted hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
        {tab === 'recent' && (
          <button type="button" onClick={clearHistory} className="ms-auto rounded py-1 text-label text-muted transition-colors hover:text-danger">
            {t('history.clear')}
          </button>
        )}
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      {items.length === 0 ? (
        <p className="px-1 py-3 text-label text-muted">{t(tab === 'recent' ? 'history.empty' : 'history.emptyFavorites')}</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl bg-card">
          {items.map((item) => {
            const text = item.englishText || item.turkishText;
            return (
              <li key={item.id} title={item.turkishText} className="group relative flex h-10 items-center gap-2 ps-3 pe-1.5">
                <p dir="auto" className="min-w-0 flex-1 truncate text-body">{text}</p>
                <span className="pe-1.5 text-caption tabular-nums text-muted group-focus-within:hidden group-hover:hidden">
                  {timeAgo(item.timestamp)}
                </span>
                {/* Stays in the tab order while invisible, so the keyboard reveals it too */}
                <div className="absolute end-1.5 opacity-0 group-focus-within:static group-focus-within:opacity-100 group-hover:static group-hover:opacity-100">
                  <EntryActions text={text} item={item} onError={setError} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
