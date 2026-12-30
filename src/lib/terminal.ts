import { invoke } from '@tauri-apps/api/core';
import { withoutControls } from './liveText';

export async function sendToTerminal(text: string, terminal: string, autoSubmit: boolean) {
  await invoke('copy_text', { text: withoutControls(text) });
  // Hide Voice Prompt window so it doesn't steal focus from the terminal
  await invoke('hide_window');
  await invoke('send_to_terminal', { terminal, autoSubmit });
}
