import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { skipIntro, startButton } from '../steps.mjs';

export default {
  feature: 'onboarding.md',
  options: {
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
    engine: { supported: true, installed: true, translation: 'unsupported' },
  },
  async run(app) {
    const { page, shot, calls, requests } = app;
    await skipIntro(page);
    const engines = page.getByRole('radiogroup', { name: 'Speech engine' });
    await page.getByRole('button', { name: 'Speech engine' }).click();
    await expect(engines.getByRole('radio')).toHaveCount(2);
    await expect(engines.getByRole('radio', { name: 'TinyASR Recommended' })).toBeChecked();
    await expect(page.getByText('Ready').first()).toBeVisible();
    await shot('engines');

    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Allow' }).first().click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Start using it' }).click();
    await startButton(page).click();
    await expect.poll(async () => (await calls('start_dictation')).length).toBe(1);
    const { engine, translate } = (await calls('start_dictation'))[0].args;
    assert.deepEqual({ engine, translate }, { engine: 'tinyasr', translate: false });
    await shot('dictating');
    assert.equal(requests.length, 0, 'nothing is sent anywhere');
  },
};
