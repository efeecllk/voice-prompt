import { API_KEY } from './app.mjs';
import { expect } from './expect.mjs';

export const SHORTCUT = 'CommandOrControl+Shift+Space';
export const cloudSettings = { sourceLanguage: 'tr', onboardingDone: true, engine: 'cloud', mode: 'translate' };
export const ready = { apiKey: API_KEY, settings: cloudSettings };
export const onDevice = { settings: { sourceLanguage: 'tr', onboardingDone: true, engine: 'local', mode: 'translate' } };

export const startButton = (page) => page.getByRole('button', { name: 'Start dictation' });
export const stopButton = (page) => page.getByRole('button', { name: 'Stop dictation' });

export async function dictate({ page }) {
  await startButton(page).click();
  await stopButton(page).click();
  await expect(startButton(page)).toBeEnabled();
}
