import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, ready } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    const { page, shot, calls } = app;
    await expect(page.getByText('Click to record')).toBeVisible();
    await app.pressShortcut(SHORTCUT);
    await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
    await app.pressShortcut(SHORTCUT);
    await expect(page.getByText('Click to record')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByText('Click to record')).toBeVisible();
    await shot('after-both');
    assert.equal((await calls('copy_text')).length, 2);
  },
};
