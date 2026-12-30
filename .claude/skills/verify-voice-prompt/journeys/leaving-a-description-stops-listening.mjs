import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, ready } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: { ...onDevice, apiKey: ready.apiKey },
  async run(app) {
    const { page, requests, calls } = app;
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText('Advanced', { exact: true }).click();
    await page.getByText('Custom templates').click();
    await page.getByRole('button', { name: 'New template' }).first().click();
    await page.getByRole('button', { name: 'Speak' }).evaluate((button) => {
      button.click();
      button.click();
    });
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    assert.equal((await calls('start_dictation')).length, 1);
    await app.emit('dictation', { type: 'final', text: 'Yarım kalan tarif' });
    await page.getByRole('button', { name: 'Back' }).click();
    await expect.poll(async () => (await calls('stop_dictation')).length).toBe(1);
    await page.waitForTimeout(300);
    assert.deepEqual(requests, [], 'an abandoned description is not sent');
  },
};
