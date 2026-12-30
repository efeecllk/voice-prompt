import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { dictate, ready, startButton } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    const { page, shot, openai, calls } = app;
    const alert = page.getByRole('alert');
    openai.failWith = 'The server had an error';
    await dictate(app);
    await expect(alert).toHaveText('The server had an error');
    await shot('api-error');
    openai.failWith = null;
    openai.transcript = { text: '   ' };
    await dictate(app);
    await expect(alert).toHaveText('No speech was recognised. Please try again.');
    await app.failMicrophone('No microphone found');
    await startButton(page).click();
    await expect(alert).toHaveText('No microphone found');
    await shot('no-microphone');
    assert.equal((await calls('copy_text')).length, 0);
    await app.failMicrophone(null);
    openai.transcript = { text: 'Tekrar dene' };
    await dictate(app);
    await expect(page.getByText('Tekrar dene').first()).toBeVisible();
    await expect(alert).toBeHidden();
  },
};
