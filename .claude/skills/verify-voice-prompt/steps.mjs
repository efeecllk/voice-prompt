import { API_KEY } from './app.mjs';
import { expect } from './expect.mjs';

export const SHORTCUT = 'CommandOrControl+Shift+Space';
export const cloudSettings = { sourceLanguage: 'tr', onboardingDone: true, engine: 'cloud', mode: 'translate' };
export const ready = { apiKey: API_KEY, settings: cloudSettings };
export const onDevice = { settings: { sourceLanguage: 'tr', onboardingDone: true, engine: 'local', mode: 'translate' } };

export const startButton = (page) => page.getByRole('button', { name: 'Start dictation' });
export const stopButton = (page) => page.getByRole('button', { name: 'Stop dictation' });

export async function speak(page, language) {
  await page.getByRole('button', { name: /^Spoken language/ }).click();
  await expect(page.locator('input[role=combobox]')).toBeFocused();
  await page.keyboard.type(language);
  await page.getByRole('option', { name: language }).first().click();
}

export const appleLacksUzbek = (page) =>
  page.evaluate(() => {
    const native = window.__TAURI_INTERNALS__;
    const { invoke } = native;
    native.invoke = async (command, args) => {
      const answer = await invoke(command, args);
      const lacking = command === 'engine_status' && args.engine === 'local' && args.locale.startsWith('uz');
      return lacking ? { supported: false, installed: false, translation: 'unsupported' } : answer;
    };
  });

export const skipIntro = (page) => page.getByRole('button', { name: 'Skip for now' }).click();

export async function dictate({ page }) {
  await startButton(page).click();
  await stopButton(page).click();
  await expect(startButton(page)).toBeEnabled();
}
