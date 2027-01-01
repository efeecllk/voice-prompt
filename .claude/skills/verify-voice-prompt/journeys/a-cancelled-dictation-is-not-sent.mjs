import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, ready, startButton, stopButton } from '../steps.mjs';

const template = { id: 'mine', name: 'Commit message', description: '', icon: '✨', systemPrompt: 'Write a commit message.', outputFormat: 'text', createdAt: 0, updatedAt: 0 };

async function cancel(app, whileRecording = () => {}) {
  const { page } = app;
  await startButton(page).click();
  await expect(stopButton(page)).toBeVisible();
  await whileRecording();
  await app.pressShortcut('Escape');
  await expect(startButton(page)).toBeEnabled();
  await expect(page.getByRole('alert')).toHaveCount(0);
  assert.deepEqual(app.requests, [], 'nothing goes to an AI service');
  assert.equal((await app.calls('copy_text')).length, 0);
}

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    await cancel(app);
    await app.shot('cloud');
    assert.equal((await app.calls('stop_recording')).length, 1, 'the microphone is closed');

    const rewriting = await app.open('a-cancelled-template-is-not-sent', {
      apiKey: ready.apiKey,
      settings: { ...onDevice.settings, outputPrompt: 'mine', customOutputFormats: [template] },
    });
    await cancel(rewriting, () => rewriting.emit('dictation', { type: 'final', text: 'Hatayı düzelttim' }));
    await rewriting.shot('template');
    assert.deepEqual(await rewriting.finish(), []);
  },
};
