import { useState } from 'react';
import { open } from '@tauri-apps/plugin-shell';
import { useAppStore } from '../../stores/appStore';
import { validateApiKey } from '../../lib/openai';
import { EyeIcon, EyeOffIcon } from '../icons';
import { Button, IconButton } from '../ui';

export default function ApiKeyField({ onSaved }: { onSaved?: () => void }) {
  const { apiKey, setApiKey } = useAppStore();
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
      if (key && !(await validateApiKey(key))) {
        setError('OpenAI rejected this key. Check that you copied all of it.');
        return;
      }
      await setApiKey(key);
      onSaved?.();
    } catch {
      setError("Couldn't reach OpenAI. Check your internet connection.");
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
      <label htmlFor="openai-key" className="text-body font-medium">OpenAI API key</label>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            id="openai-key"
            type={visible ? 'text' : 'password'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="sk-..."
            autoComplete="off"
            spellCheck={false}
            className="h-8 w-full rounded-lg bg-well pl-2.5 pr-9 text-body placeholder:text-muted"
          />
          <span className="absolute right-0.5 top-0.5">
            <IconButton label={visible ? 'Hide key' : 'Show key'} onClick={() => setVisible(!visible)}>
              {visible ? <EyeOffIcon size={14} /> : <EyeIcon size={14} />}
            </IconButton>
          </span>
        </div>
        <Button type="submit" variant="primary" disabled={busy || key === apiKey}>
          {busy ? 'Checking…' : key === apiKey && key ? 'Saved' : 'Save'}
        </Button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-label text-danger">{error}</p>}
      <p className="mt-1.5 text-label text-muted">
        Stored only on this computer.{' '}
        <button
          type="button"
          onClick={() => open('https://platform.openai.com/api-keys')}
          className="font-medium text-ink underline underline-offset-2"
        >
          Get a key
        </button>
      </p>
    </form>
  );
}
