import assert from 'node:assert/strict';
import { API_KEY } from '../app.mjs';
import { expect } from '../expect.mjs';
import { onDevice, startButton, stopButton } from '../steps.mjs';

const settings = { ...onDevice.settings, sourceLanguage: 'auto', appLanguage: 'en' };
const picker = (page, name) => page.getByRole('button', { name: `Spoken language: ${name}`, exact: true });

async function startOn(page, systemLanguage) {
  await page.addInitScript((value) => Object.defineProperty(navigator, 'language', { value }), systemLanguage);
  await page.waitForLoadState('networkidle');
  await page.reload();
}

export default {
  feature: 'dictation.md',
  options: { apiKey: API_KEY, settings },
  async run(app) {
    const { page, shot, calls, open } = app;
    await startOn(page, 'tr-TR');
    await expect(picker(page, 'Same as the system (Turkish)')).toHaveText('Türkçe');
    await picker(page, 'Same as the system (Turkish)').click();
    await expect(page.getByRole('option', { name: 'Same as the system Turkish', exact: true })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Detect automatically' })).toHaveCount(0);
    await shot('on-device');
    await page.keyboard.press('Escape');

    await startButton(page).click();
    await stopButton(page).click();
    await expect(startButton(page)).toBeEnabled();
    assert.equal((await calls('start_dictation'))[0].args.locale, 'tr-TR', 'the engine gets the language that is named');

    await page.getByRole('button', { name: 'Settings' }).click();
    await expect(page.getByText('Speech model: Turkish')).toBeVisible();
    await shot('settings');
    await page.getByRole('radio', { name: 'Cloud' }).click();
    await picker(page, 'Detect automatically').click();
    await expect(page.getByRole('option', { name: 'Detect automatically', exact: true })).toBeVisible();
    await expect(page.getByRole('option', { name: 'Same as the system' })).toHaveCount(0);
    await shot('cloud');

    const unknown = await open('automatic-language-not-offered', {
      settings,
      engine: { supported: false, installed: false, translation: 'unsupported' },
    });
    await startOn(unknown.page, 'eo');
    await expect(picker(unknown.page, 'Same as the system (Esperanto)')).toBeVisible();
    await expect(unknown.page.getByText('for this language: Esperanto.')).toBeVisible();
    await expect(unknown.page.getByText('Detect automatically')).toHaveCount(0);
    await unknown.shot('message');
    const problems = await unknown.finish();
    if (problems.length) throw new Error(problems.join('\n'));
  },
};
