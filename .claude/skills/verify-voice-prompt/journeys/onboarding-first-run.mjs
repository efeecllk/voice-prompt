import { API_KEY } from '../app.mjs';
import { expect } from '../expect.mjs';

export default {
  feature: 'onboarding.md',
  async run(app) {
    const { page, shot } = app;
    await expect(page.getByRole('heading', { name: 'Connect OpenAI' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await page.getByPlaceholder('sk-...').fill('sk-wrong');
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('OpenAI rejected this key')).toBeVisible();
    await shot('rejected-key');
    await page.getByPlaceholder('sk-...').fill(API_KEY);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Allow microphone' }).click();
    await expect(page.getByText('Microphone allowed')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: "Skip, I'll only copy results" }).click();
    await shot('done');
    await page.getByRole('button', { name: 'Start using Voice Prompt' }).click();
    await expect(page.getByText('Click to record')).toBeVisible();
    await page.reload();
    await expect(page.getByText('Click to record')).toBeVisible();
    await shot('after-reload');
  },
  options: { accessibility: false },
};
