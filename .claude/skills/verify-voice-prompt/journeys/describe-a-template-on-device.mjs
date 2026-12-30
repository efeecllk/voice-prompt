import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, ready } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: { ...onDevice, apiKey: ready.apiKey },
  async run(app) {
    const { page, shot, openai, requests, calls } = app;
    openai.answer = JSON.stringify({ name: 'Commit message', description: 'Writes a commit message', systemPrompt: 'Write a commit message.' });
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByText('Advanced', { exact: true }).click();
    await page.getByText('Custom templates').click();
    await page.getByRole('button', { name: 'New template' }).first().click();
    await page.getByRole('button', { name: 'Speak' }).click();
    await app.emit('dictation', { type: 'final', text: 'Commit mesajı yazsın' });
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect.poll(() => requests.length).toBe(1);
    assert.equal(requests[0].path, '/v1/chat/completions');
    assert.match(requests[0].body, /Commit mesajı yazsın/);
    assert.equal((await calls('start_recording')).length, 0, 'the recording stays on the device');
    await expect(page.getByRole('button', { name: 'Speak' })).toBeEnabled();
    await shot('filled');
  },
};
