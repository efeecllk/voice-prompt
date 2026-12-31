import { invoke } from '@tauri-apps/api/core';
import { showLanguage, t } from '../i18n';

export async function applyAppLanguage(choice: string) {
  await showLanguage(choice).catch(console.error);
  await invoke('translate_menu', {
    labels: {
      open: t('tray.open'),
      settings: t('tray.settings'),
      quit: t('tray.quit'),
      quitConfirm: t('tray.quitConfirm'),
      close: t('tray.close'),
      closeConfirm: t('tray.closeConfirm'),
      cancel: t('tray.cancel'),
    },
  }).catch(console.error);
}
