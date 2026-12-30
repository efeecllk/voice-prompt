import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, cloudSettings } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: { settings: cloudSettings },
  async run(app) {
    const { page, shot, calls } = app;
    await expect(page.getByText('needs an API key before you can speak')).toBeVisible();
    await app.pressShortcut(SHORTCUT);
    await expect(page.getByRole('alert')).toContainText('API key in Settings');
    await shot('blocked');
    assert.equal((await calls('start_recording')).length, 0);
    await page.getByRole('button', { name: 'Add key' }).click();
    await expect(page.getByLabel('OpenAI API key')).toBeVisible();
  },
};
