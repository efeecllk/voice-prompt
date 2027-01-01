import { useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { t } from '../../i18n';
import PhraseList from '../PhraseList';
import { Button } from '../ui';

export default function MyWords() {
  const { myWords, addWord, removeWord } = useAppStore();
  const [draft, setDraft] = useState('');

  return (
    <div className="space-y-2 px-3 py-2.5">
      <div>
        <p className="text-body font-medium">{t('words.title')}</p>
        <p className="text-label text-muted">{t('words.hint')}</p>
      </div>
      {myWords.length > 0 && <PhraseList phrases={myWords} onRemove={removeWord} />}
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          addWord(draft);
          setDraft('');
        }}
      >
        <input
          dir="auto"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          aria-label={t('words.title')}
          spellCheck={false}
          className="h-8 min-w-0 flex-1 rounded-lg bg-well px-2.5 text-body"
        />
        <Button type="submit" disabled={!draft.trim()}>{t('commands.add')}</Button>
      </form>
    </div>
  );
}
