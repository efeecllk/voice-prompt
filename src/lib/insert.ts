import { invoke } from '@tauri-apps/api/core';
import { t } from '../i18n';
import { singleLine, withoutControls } from './liveText';

export async function insertAtCursor(text: string) {
  await invoke('copy_text', { text: withoutControls(singleLine(text)) });
  try {
    await invoke('paste_into_last_app');
  } catch (err) {
    if (err === 'accessibility') {
      invoke('check_accessibility', { prompt: true }).catch(console.error);
      throw new Error(`${t('error.allowFirst')} ${t('typing.newMacOS')}`);
    }
    if (err === 'focus-changed') throw new Error(t('error.noOtherApp'));
    throw err;
  }
}
