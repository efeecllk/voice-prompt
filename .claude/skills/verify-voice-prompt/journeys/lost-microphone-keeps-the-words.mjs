import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, startButton, stopButton } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: onDevice,
  async run(app) {
    const { page, shot, calls } = app;
    await startButton(page).click();
    await expect(stopButton(page)).toBeVisible();
    await app.emit('dictation', { type: 'final', text: 'Giriş sayfasını düzelt.', translation: 'Fix the login page.' });
    await app.emit('dictation', { type: 'error', message: 'The microphone stopped or was disconnected.' });
    await expect(page.getByRole('alert')).toHaveText(
      'The microphone stopped or was disconnected. The text so far was copied.'
    );
    await expect(stopButton(page)).toBeHidden();
    await expect(page.getByRole('region', { name: 'Latest result' }).getByText('Fix the login page.')).toBeVisible();
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Fix the login page.']);
    await shot('microphone-lost');
    await startButton(page).click();
    await expect(stopButton(page)).toBeVisible();
    await expect(page.getByRole('alert')).toBeHidden();
  },
};
