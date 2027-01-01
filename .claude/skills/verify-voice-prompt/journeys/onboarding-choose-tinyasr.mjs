import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { skipIntro, startButton } from '../steps.mjs';

export default {
  feature: 'onboarding.md',
  async run(app) {
    const { page, shot, calls, requests } = app;
    await skipIntro(page);
    const engines = page.getByRole('radiogroup', { name: 'Speech engine' });
    await expect(page.getByText('Ready').first()).toBeVisible();
    await expect(engines).toBeHidden();
    await expect(page.getByText('TinyASR')).toHaveCount(0);
    await shot('no-engine-to-choose');

    await page.getByRole('button', { name: 'Speech engine' }).click();
    await expect(engines.getByRole('radio')).toHaveCount(3);
    await expect(page.getByText('Open source, by Telegram')).toBeVisible();
    await expect(engines.getByRole('radio', { name: 'Apple Recommended' })).toBeChecked();
    await shot('engines');

    await engines.getByRole('radio', { name: 'Cloud' }).click();
    await expect(page.getByLabel('OpenAI API key')).toBeVisible();
    await shot('cloud');

    await engines.getByRole('radio', { name: 'TinyASR' }).click();
    await expect(page.getByLabel('OpenAI API key')).toBeHidden();
    await expect(page.getByText('Ready').first()).toBeVisible();
    assert.equal((await calls('engine_status')).at(-1).args.engine, 'tinyasr');
    await shot('tinyasr');
    await page.reload();
    await skipIntro(page);
    await page.getByRole('button', { name: 'Speech engine' }).click();
    await expect(engines.getByRole('radio', { name: 'TinyASR' })).toBeChecked();

    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Allow' }).first().click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Start using it' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'On-device' })).toBeVisible();
    await startButton(page).click();
    await expect.poll(async () => (await calls('start_dictation')).at(-1)?.args.engine).toBe('tinyasr');
    await shot('dictating');
    assert.equal(requests.length, 0, 'nothing is sent anywhere');
  },
};
