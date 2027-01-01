import { API_KEY } from '../app.mjs';
import { expect } from '../expect.mjs';
import { skipIntro, startButton } from '../steps.mjs';

export default {
  feature: 'onboarding.md',
  options: { accessibility: false, engine: { supported: false, installed: false, translation: 'unsupported' } },
  async run(app) {
    const { page, shot } = app;
    await skipIntro(page);
    await expect(page.getByRole('heading', { name: 'Speak, and it types' })).toBeVisible();
    const key = page.getByLabel('OpenAI API key');
    await key.fill('sk-wrong');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('OpenAI rejected this key')).toBeVisible();
    await shot('rejected-key');
    await key.fill(API_KEY);
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Allow' }).first().click();
    await expect(page.getByText('Allowed')).toBeVisible();
    await shot('permissions');
    await page.getByRole('button', { name: 'Skip for now' }).click();
    await page.getByRole('button', { name: 'Start using it' }).click();
    await expect(startButton(page)).toBeEnabled();
    await page.reload();
    await expect(startButton(page)).toBeEnabled();
    await shot('after-reload');
  },
};
