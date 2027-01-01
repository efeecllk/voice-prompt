import { ReactNode, useState } from 'react';
import { useAppStore } from '../../stores/appStore';
import { generateOutputFormatFromVoice, generatePromptFromVoice } from '../../lib/cloud';
import { useFlash } from '../hooks';
import { CheckIcon, CopyIcon, PlusIcon, TrashIcon } from '../icons';
import IconButton from '../IconButton';
import { Button, ViewHeader } from '../ui';
import VoiceFill from './VoiceFill';
import { t, tx } from '../../i18n';

export type LibraryKind = 'formats' | 'prompts';

interface Draft {
  id?: string;
  name: string;
  description: string;
  systemPrompt: string;
  icon: string;
}

const EMPTY: Draft = { name: '', description: '', systemPrompt: '', icon: '✨' };
const ICONS = ['✨', '🚀', '💡', '🎯', '📝', '🔧', '🎨', '⚡', '🌟', '💬', '📊', '🔍'];

const SAMPLE = `You are a helpful assistant. Process the following {sourceLang} input and respond accordingly.

## Instructions
- Be concise and clear
- Focus on the user's intent

## Output
Provide your response based on the input.`;

const COPY = {
  formats: { title: 'advanced.templates', add: 'library.newTemplate', edit: 'library.editTemplate', empty: 'library.emptyTemplates' },
  prompts: { title: 'advanced.prompts', add: 'library.newPrompt', edit: 'library.editPrompt', empty: 'library.emptyPrompts' },
} as const;

const input = 'w-full rounded-lg bg-card px-2.5 py-2 text-body placeholder:text-muted disabled:opacity-60';

// Custom templates (applied to results) and My prompts (a library to copy from) are edited alike
export default function PromptLibrary({ kind, onBack }: { kind: LibraryKind; onBack: () => void }) {
  const store = useAppStore();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [copied, flashCopied] = useFlash();

  const formats = kind === 'formats';
  const copy = COPY[kind];
  const items: (Draft & { id: string })[] = formats
    ? store.customOutputFormats
    : store.customPrompts.map((p) => ({ ...p, icon: '' }));

  const copyText = (text: string, key: string) =>
    navigator.clipboard.writeText(text).then(() => flashCopied(key)).catch(console.error);

  const remove = (id: string) => {
    if (confirming !== id) return setConfirming(id);
    setConfirming(null);
    if (!formats) return store.deleteCustomPrompt(id);
    store.deleteCustomOutputFormat(id);
    if (store.outputPrompt === id) store.setOutputPrompt('default-translation');
  };

  if (draft) {
    const text = { name: draft.name.trim(), description: draft.description.trim(), systemPrompt: draft.systemPrompt.trim() };

    const save = () => {
      const format = { ...text, icon: draft.icon };
      if (formats && draft.id) store.updateCustomOutputFormat(draft.id, format);
      else if (formats) store.addCustomOutputFormat({ ...format, outputFormat: 'text' });
      else if (draft.id) store.updateCustomPrompt(draft.id, text);
      else store.addCustomPrompt(text);
      setDraft(null);
    };

    const field = (key: keyof typeof text, label: string, control: ReactNode, extra?: ReactNode) => (
      <div>
        <div className="flex h-7 items-center justify-between px-1">
          <label htmlFor={`draft-${key}`} className="text-label font-semibold text-muted">{label}</label>
          <span className="flex items-center gap-1">
            {extra}
            {text[key] && (
              <IconButton label={copied === key ? t('common.copied') : t('library.copyField', { field: label })} onClick={() => copyText(draft[key], key)}>
                {copied === key ? <CheckIcon size={13} className="text-good" /> : <CopyIcon size={13} />}
              </IconButton>
            )}
          </span>
        </div>
        {control}
      </div>
    );
    const bind = (key: keyof typeof text) => ({
      id: `draft-${key}`,
      value: draft[key],
      disabled: busy,
      onChange: (e: { target: { value: string } }) => setDraft({ ...draft, [key]: e.target.value }),
    });

    return (
      <div className="flex h-full flex-col">
        <ViewHeader title={t(draft.id ? copy.edit : copy.add)} onBack={() => setDraft(null)}>
          <Button variant="primary" onClick={save} disabled={busy || !text.name || !text.systemPrompt}>{t('common.save')}</Button>
        </ViewHeader>
        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3 pt-1">
          {!draft.id && (
            <VoiceFill
              generate={formats ? generateOutputFormatFromVoice : generatePromptFromVoice}
              onGenerated={({ name, description, systemPrompt }) => setDraft({ ...draft, name, description, systemPrompt })}
              onBusyChange={setBusy}
            />
          )}
          {field('name', t('library.name'), <input type="text" placeholder={t('library.namePlaceholder')} className={input} {...bind('name')} />)}
          {field('description', t('library.description'), <input type="text" placeholder={t('library.optional')} className={input} {...bind('description')} />)}
          {field(
            'systemPrompt',
            t('library.instructions'),
            <textarea rows={8} placeholder={t('library.instructionsPlaceholder')} className={`${input} resize-none`} {...bind('systemPrompt')} />,
            formats && !draft.systemPrompt && (
              <button type="button" onClick={() => setDraft({ ...draft, systemPrompt: SAMPLE })} className="rounded text-label font-medium underline underline-offset-2">
                {t('library.example')}
              </button>
            )
          )}
          <p className="px-1 text-label text-muted">
            {tx('library.placeholderHint', { sourceLang: <code className="font-mono text-ink">{'{sourceLang}'}</code> })}
          </p>
          {formats && (
            <div role="group" aria-label={t('library.icon')} className="grid grid-cols-6 gap-1 rounded-xl bg-card p-1.5">
              {ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  aria-pressed={draft.icon === icon}
                  onClick={() => setDraft({ ...draft, icon })}
                  className={`h-8 rounded-lg text-title transition-colors ${draft.icon === icon ? 'bg-ink/[0.14]' : 'hover:bg-ink/[0.07]'}`}
                >
                  {icon}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <ViewHeader title={t(copy.title)} onBack={onBack}>
        <IconButton label={t(copy.add)} onClick={() => setDraft(EMPTY)}>
          <PlusIcon size={16} />
        </IconButton>
      </ViewHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {items.length === 0 ? (
          <div className="space-y-3 px-1">
            <p className="text-body text-muted">{t(copy.empty)}</p>
            <Button variant="primary" onClick={() => setDraft(EMPTY)}>{t(copy.add)}</Button>
          </div>
        ) : (
          <ul className="divide-y divide-line rounded-xl bg-card">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-1 pe-1.5">
                <button type="button" onClick={() => setDraft(item)} className="min-w-0 flex-1 rounded-xl py-2.5 ps-3 text-start">
                  <span className="block truncate text-body font-medium">{item.icon} {item.name}</span>
                  <span className="block truncate text-label text-muted">{item.description || item.systemPrompt}</span>
                </button>
                {!formats && (
                  <IconButton label={t(copied === item.id ? 'common.copied' : 'library.copyPrompt')} onClick={() => copyText(item.systemPrompt, item.id)}>
                    {copied === item.id ? <CheckIcon size={14} className="text-good" /> : <CopyIcon size={14} />}
                  </IconButton>
                )}
                {confirming === item.id ? (
                  <Button className="!text-danger" onClick={() => remove(item.id)} onBlur={() => setConfirming(null)} autoFocus>{t('common.delete')}</Button>
                ) : (
                  <IconButton label={t('library.deleteItem', { name: item.name })} onClick={() => remove(item.id)}>
                    <TrashIcon size={14} />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
