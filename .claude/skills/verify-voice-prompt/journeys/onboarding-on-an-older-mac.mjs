import { expect } from '../expect.mjs';
import { startButton } from '../steps.mjs';

export default {
  feature: 'onboarding.md',
  options: {
    settings: { sourceLanguage: 'tr', engine: 'local', mode: 'translate' },
    engine: {
      local: { supported: false, installed: false, translation: 'unsupported' },
      tinyasr: { supported: true, installed: true, translation: 'unsupported' },
    },
  },
  async run(app) {
    const { page, shot, calls } = app;
    const tinyasr = page.getByRole('radio', { name: 'TinyASR Recommended' });
    await expect(tinyasr).toBeVisible();
    await shot('recommended');
    await tinyasr.click();
    await expect(page.getByText('Ready').first()).toBeVisible();

    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Allow' }).first().click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(startButton(page)).toBeEnabled();
    await shot('ready-to-try');
    await page.getByRole('button', { name: 'Start using it' }).click();

    await page.reload();
    await page.getByRole('button', { name: 'TinyASR' }).click();
    await expect(tinyasr).toBeChecked();
    await shot('after-a-restart');
    await page.getByRole('button', { name: 'Back' }).click();
    await startButton(page).click();
    await expect.poll(async () => (await calls('start_dictation')).at(-1)?.args.translate).toBe(false);
  },
};
