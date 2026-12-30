import { API_KEY } from './app.mjs';
import { expect } from './expect.mjs';

export const SHORTCUT = 'CommandOrControl+Shift+Space';
export const ready = { apiKey: API_KEY, settings: { onboardingDone: true } };

export const recordButton = (page) => page.locator('p', { hasText: /Click to record|Recording\.\.\./ }).locator('xpath=preceding-sibling::div//button');

export async function dictate({ page }) {
  await recordButton(page).click();
  await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
  await recordButton(page).click();
  await expect(page.getByText('Click to record')).toBeVisible();
}
