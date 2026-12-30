import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, ready } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: { ...onDevice, apiKey: ready.apiKey },
  async run(app) {
    const { page, openai, requests, calls } = app;
    const speak = page.getByRole('button', { name: 'Speak' });
    const stop = page.getByRole('button', { name: 'Stop' });
    const back = page.getByRole('button', { name: 'Back' });
    const newTemplate = page.getByRole('button', { name: 'New template' }).first();
    const openTemplates = async () => {
      await page.getByText('Custom templates').click();
      await newTemplate.click();
    };
    openai.answer = JSON.stringify({ name: 'Late', description: '', systemPrompt: 'Late.' });
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText('Advanced', { exact: true }).click();
    await openTemplates();

    await speak.evaluate((button) => {
      button.click();
      button.click();
    });
    await expect(stop).toBeVisible();
    assert.equal((await calls('start_dictation')).length, 1, 'a double click starts one session');
    await app.emit('dictation', { type: 'final', text: 'Yarım kalan tarif' });
    await back.click();
    await expect.poll(async () => (await calls('stop_dictation')).length).toBe(1);
    await page.waitForTimeout(300);
    assert.deepEqual(requests, [], 'on-device, leaving while it listens sends nothing');

    await newTemplate.click();
    await speak.click();
    await expect(stop).toBeVisible();
    await app.emit('dictation', { type: 'final', text: 'Yazılırken çıkılan tarif' });
    openai.delayMs = 600;
    await stop.click();
    await expect.poll(() => requests.length).toBe(1);
    await back.click();
    await newTemplate.click();
    await expect(page.getByRole('textbox').first()).toBeEnabled({ timeout: 300 });
    await back.click();
    await page.waitForTimeout(1000);
    await expect(newTemplate).toBeVisible();
    await expect(speak).toHaveCount(0);

    await app.slowMicrophone(400);
    await newTemplate.click();
    await speak.click();
    await back.click();
    await page.waitForTimeout(800);
    await newTemplate.click();
    await expect(page.getByRole('textbox').first()).toBeEnabled({ timeout: 300 });
    await back.click();

    openai.delayMs = 0;
    await back.click();
    await page.getByRole('button', { name: 'Cloud' }).or(page.getByRole('radio', { name: 'Cloud' })).first().click();
    await openTemplates();
    await speak.click();
    await expect(stop).toBeVisible();
    await back.click();
    await expect.poll(async () => (await calls('stop_recording')).length).toBe(1);
    await page.waitForTimeout(300);
    assert.equal(requests.length, 1, 'in the cloud, leaving while it listens uploads nothing');
  },
};
