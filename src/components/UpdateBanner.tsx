import { useState, useEffect } from 'react';
import { check, Update } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { Button, Notice } from './ui';
import { t } from '../i18n';

// Checks the latest GitHub release once at startup; renders nothing unless a newer
// signed build exists.
export default function UpdateBanner() {
  const [update, setUpdate] = useState<Update | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    check().then(setUpdate).catch((err) => console.error('Update check failed:', err));
  }, []);

  if (!update) return null;

  const handleInstall = async () => {
    setInstalling(true);
    try {
      await update.downloadAndInstall();
      await relaunch();
    } catch (err) {
      console.error('Update failed:', err);
      setInstalling(false);
    }
  };

  return (
    <div className="px-3 pt-3">
      <Notice
        action={
          <Button variant="primary" onClick={handleInstall} disabled={installing}>
            {t(installing ? 'update.installing' : 'update.install')}
          </Button>
        }
      >
        {t('update.ready', { version: update.version })}
      </Notice>
    </div>
  );
}
