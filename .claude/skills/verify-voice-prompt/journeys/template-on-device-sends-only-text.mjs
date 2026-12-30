import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, ready, startButton, stopButton } from '../steps.mjs';

const template = { id: 'mine', name: 'Commit message', description: '', icon: '✨', systemPrompt: 'Write a commit message.', outputFormat: 'text', createdAt: 0, updatedAt: 0 };

export default {
  feature: 'dictation.md',
  options: { apiKey: ready.apiKey, settings: { ...onDevice.settings, outputPrompt: 'mine', customOutputFormats: [template] } },
  async run(app) {
    const { page, shot, openai, requests, calls } = app;
    const speak = async () => {
      await startButton(page).click();
      await expect(stopButton(page)).toBeVisible();
      await app.emit('dictation', { type: 'final', text: 'Hatayı düzelttim' });
      await stopButton(page).click();
      await expect(startButton(page)).toBeEnabled();
    };
    openai.answer = 'fix: the bug';
    await speak();
    await expect(page.getByText('fix: the bug').first()).toBeVisible();
    await shot('rewritten');
    assert.deepEqual(requests.map((request) => request.path), ['/v1/chat/completions']);
    assert.equal((await calls('start_recording')).length, 0);
    openai.failWith = 'Out of credit';
    await speak();
    await expect(page.getByRole('alert')).toContainText('Out of credit The text so far was copied.');
    assert.equal((await calls('copy_text')).at(-1).args.text, 'Hatayı düzelttim');
  },
};
