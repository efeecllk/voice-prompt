import { useState } from 'react';
import { HistoryItem, useAppStore } from '../stores/appStore';
import { insertAtCursor } from '../lib/insert';
import { useFlash } from './hooks';
import IconButton from './IconButton';
import { AppLogoIcon, CheckIcon, CopyIcon, FileTextIcon, StarFilledIcon, StarIcon } from './icons';
import { t } from '../i18n';
import { explain } from '../i18n/nativeErrors';

interface EntryActionsProps {
  text: string;
  item?: HistoryItem;
  onError: (message: string) => void;
}

export default function EntryActions({ text, item, onError }: EntryActionsProps) {
  const { toggleFavorite, addCustomPrompt } = useAppStore();
  const [done, flash] = useFlash();
  const [sending, setSending] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      flash('copy');
    } catch (err) {
      onError(t('entry.copyFailed', { error: String(err) }));
    }
  };

  const insert = async () => {
    setSending(true);
    try {
      await insertAtCursor(text);
      flash('insert');
    } catch (err) {
      onError(t('entry.insertFailed', { error: explain(err) }));
    } finally {
      setSending(false);
    }
  };

  const saveAsPrompt = ({ turkishText }: HistoryItem) => {
    const words = text.split(' ');
    addCustomPrompt({
      name: words.slice(0, 4).join(' ') + (words.length > 4 ? '...' : ''),
      description: turkishText,
      systemPrompt: text,
    });
    flash('prompt');
  };

  const check = <CheckIcon size={14} className="text-good" />;

  return (
    <div className="flex flex-none items-center">
      {item?.isFavorite && (
        <IconButton label={t(done === 'prompt' ? 'common.saved' : 'entry.savePrompt')} onClick={() => saveAsPrompt(item)}>
          {done === 'prompt' ? check : <FileTextIcon size={14} />}
        </IconButton>
      )}
      {item && (
        <IconButton label={t('entry.favorite')} aria-pressed={!!item.isFavorite} onClick={() => toggleFavorite(item.id)}>
          {item.isFavorite ? <StarFilledIcon size={14} className="text-amber-ink" /> : <StarIcon size={14} />}
        </IconButton>
      )}
      <IconButton label={t(done === 'insert' ? 'entry.inserted' : 'entry.insert')} onClick={insert} disabled={sending}>
        {done === 'insert' ? check : <AppLogoIcon size={15} />}
      </IconButton>
      <IconButton label={t(done === 'copy' ? 'common.copied' : 'common.copy')} onClick={copy}>
        {done === 'copy' ? check : <CopyIcon size={14} />}
      </IconButton>
    </div>
  );
}
