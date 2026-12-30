import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: { settings: { onboardingDone: true } },
  async run(app) {
    const { page, shot, calls } = app;
    await expect(page.getByText('Please add your OpenAI API key in Settings')).toBeVisible();
    await app.pressShortcut(SHORTCUT);
    await expect(page.getByText('Add your OpenAI API key in Settings first')).toBeVisible();
    await shot('blocked');
    assert.equal((await calls('start_recording')).length, 0);
  },
};
