import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { dictate, ready, recordButton } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    const { page, shot, openai, calls } = app;
    openai.failWith = 'The server had an error';
    await dictate(app);
    await expect(page.getByText('The server had an error')).toBeVisible();
    await shot('api-error');
    openai.failWith = null;
    openai.transcript = { text: '   ' };
    await dictate(app);
    await expect(page.getByText('Could not transcribe audio')).toBeVisible();
    await app.failMicrophone('No microphone found');
    await recordButton(page).click();
    await expect(page.getByText('No microphone found')).toBeVisible();
    await shot('no-microphone');
    assert.equal((await calls('copy_text')).length, 0);
    await app.failMicrophone(null);
    openai.transcript = { text: 'Tekrar dene' };
    await dictate(app);
    await expect(page.getByText('Tekrar dene').first()).toBeVisible();
    await expect(page.getByText('No microphone found')).toBeHidden();
  },
};
