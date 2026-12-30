import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, ready, startButton, stopButton } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    const { page, shot, calls } = app;
    await expect(startButton(page)).toBeEnabled();
    await page.keyboard.press('Space');
    await expect(stopButton(page)).toBeVisible();
    await page.keyboard.press('Space');
    await expect(startButton(page)).toBeEnabled();
    assert.equal((await calls('type_text')).length, 0, 'nothing is typed into our own window');
    await app.leaveWindow();
    await app.pressShortcut(SHORTCUT);
    await expect(stopButton(page)).toBeVisible();
    await app.pressShortcut(SHORTCUT);
    await expect(startButton(page)).toBeEnabled();
    await shot('after-both');
    assert.equal((await calls('copy_text')).length, 2);
    assert.deepEqual((await calls('type_text')).map((call) => call.args), [
      { backspaces: 0, text: 'Find the bug on the login page' },
    ]);
  },
};
