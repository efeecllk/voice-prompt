import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { ready, startButton, stopButton } from '../steps.mjs';

export default {
  feature: 'cloud-recovery.md',
  options: ready,
  async run(app) {
    const { page, shot, openai, calls } = app;
    const alert = page.getByRole('alert');
    const retry = page.getByRole('button', { name: 'Try again' });

    await page.clock.install();
    await page.route('**/audio/transcriptions', () => {});
    await startButton(page).click();
    await stopButton(page).click();
    await expect.poll(async () => (await app.uploads()).length).toBe(1);
    await page.clock.fastForward('01:10');
    await expect(alert).toHaveText('The service did not answer in time.');
    await expect(startButton(page)).toBeEnabled();
    await shot('timed-out');

    await page.unroute('**/audio/transcriptions');
    openai.failWith = 'The server had an error';
    await retry.click();
    await expect(alert).toHaveText('The server had an error');
    openai.failWith = null;
    await retry.click();
    await expect(page.getByRole('region', { name: 'Latest result' }).getByText('Find the bug on the login page')).toBeVisible();
    await expect(alert).toBeHidden();
    await expect(retry).toBeHidden();
    await shot('recovered');

    assert.deepEqual(await app.uploads(), ['RIFF-verify-audio', 'RIFF-verify-audio', 'RIFF-verify-audio']);
    assert.equal((await calls('start_recording')).length, 1);
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Find the bug on the login page']);
  },
};
