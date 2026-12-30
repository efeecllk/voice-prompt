import { invoke } from '@tauri-apps/api/core';
import { singleLine, withoutControls } from './liveText';

export async function insertAtCursor(text: string) {
  await invoke('copy_text', { text: withoutControls(singleLine(text)) });
  try {
    await invoke('paste_into_last_app');
  } catch (err) {
    if (err === 'accessibility') {
      invoke('check_accessibility', { prompt: true }).catch(console.error);
      throw new Error('allow Voice Prompt under Accessibility first. The text was copied.');
    }
    if (err === 'focus-changed') throw new Error('there was no other app to go to. The text was copied.');
    throw err;
  }
}
