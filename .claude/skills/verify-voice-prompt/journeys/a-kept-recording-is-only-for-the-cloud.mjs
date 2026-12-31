import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { dictate, ready, startButton, stopButton } from '../steps.mjs';

export default {
  feature: 'cloud-recovery.md',
  options: ready,
  async run(app) {
    const { page, shot, openai, requests, calls } = app;
    const alert = page.getByRole('alert');
    const retry = page.getByRole('button', { name: 'Try again' });

    openai.failWith = 'The server had an error';
    await dictate(app);
    await expect(retry).toBeVisible();
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    assert.ok(!/recording|RIFF/i.test(stored), 'the recording must not be stored');
    await page.getByRole('button', { name: 'Switch to on-device' }).click();
    await expect(retry).toBeHidden();
    await shot('on-device-has-no-retry');
    await startButton(page).click();
    await expect(stopButton(page)).toBeVisible();
    await stopButton(page).click();
    await expect(alert).toHaveText('No speech was recognised. Please try again.');
    assert.equal(requests.length, 1);

    await page.reload();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('radio', { name: 'Cloud' }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    openai.failWith = null;
    await page.clock.install();
    let translating = false;
    await page.route('**/chat/completions', () => { translating = true; });
    await startButton(page).click();
    await stopButton(page).click();
    await expect.poll(() => translating).toBe(true);
    await expect(startButton(page)).toBeDisabled();
    await page.clock.fastForward('01:10');
    await expect(alert).toHaveText('The service did not answer in time. The text so far was copied.');
    await expect(retry).toBeHidden();
    await shot('translation-timed-out');
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Giriş sayfasındaki hatayı bul']);
  },
};
