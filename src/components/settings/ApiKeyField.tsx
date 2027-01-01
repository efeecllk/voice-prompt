import { useState } from 'react';
import { open } from '@tauri-apps/plugin-shell';
import { useAppStore } from '../../stores/appStore';
import { validateApiKey } from '../../lib/cloud';
import { PROVIDERS, type ProviderId } from '../../lib/providers';
import { EyeIcon, EyeOffIcon } from '../icons';
import IconButton from '../IconButton';
import { Button } from '../ui';
import { t } from '../../i18n';

interface ApiKeyFieldProps {
  provider: ProviderId;
  focused?: boolean;
  onSaved?: () => void;
}

export default function ApiKeyField({ provider, focused, onSaved }: ApiKeyFieldProps) {
  const { apiKeys, setApiKey } = useAppStore();
  const { name, keyHint, keyUrl } = PROVIDERS[provider];
  const apiKey = apiKeys[provider];
  const [draft, setDraft] = useState(apiKey);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = draft.trim();

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      // An empty field removes the saved key
      if (key && !(await validateApiKey({ provider, apiKey: key }))) {
        setError(t('key.rejected', { service: name }));
        return;
      }
      await setApiKey(provider, key);
      onSaved?.();
    } catch {
      setError(t('key.unreachable', { service: name }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="px-3 py-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label htmlFor={`${provider}-key`} className="text-body font-medium">{t('key.label', { service: name })}</label>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            id={`${provider}-key`}
            autoFocus={focused}
            type={visible ? 'text' : 'password'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={keyHint ?? t('key.paste')}
            autoComplete="off"
            spellCheck={false}
            className="h-8 w-full rounded-lg bg-well ps-2.5 pe-9 text-body placeholder:text-muted"
          />
          <span className="absolute end-0.5 top-0.5">
            <IconButton label={t(visible ? 'key.hide' : 'key.show')} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
            </IconButton>
          </span>
        </div>
        <Button type="submit" variant="primary" disabled={busy || key === apiKey}>
          {t(busy ? 'common.checking' : key === apiKey && key ? 'common.saved' : 'common.save')}
        </Button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-label text-danger">{error}</p>}
      <p className="mt-1.5 text-label text-muted">
        {t('key.stored')}{' '}
        <button
          type="button"
          onClick={() => open(keyUrl)}
          className="font-medium text-ink underline underline-offset-2"
        >
          {t('key.get')}
        </button>
      </p>
    </form>
  );
}
