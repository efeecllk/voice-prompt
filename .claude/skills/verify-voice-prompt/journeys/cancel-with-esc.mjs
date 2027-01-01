import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, onDevice, startButton, stopButton } from '../steps.mjs';

const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';

const escapeIsOurs = (page) => page.evaluate(() => 'Escape' in window.__native.shortcuts);
const typed = async (app) => (await app.calls('type_text')).map((call) => call.args);

async function cancelAfterASentence(app) {
  const { page, shot, calls } = app;
  await expect(startButton(page)).toBeEnabled();
  assert.equal(await escapeIsOurs(page), false, 'Esc belongs to the other apps before a dictation');
  await app.leaveWindow();
  await app.pressShortcut(SHORTCUT);
  await expect(stopButton(page)).toBeVisible();
  await app.emit('dictation', { type: 'final', text: 'Delete.', translation: 'Delete.' });
  await expect(page.getByText('Delete.')).toBeVisible();
  await app.pressShortcut('Escape');
  await expect(startButton(page)).toBeEnabled();
  await shot('cancelled');
  await expect(page.getByText('Delete.')).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  assert.equal((await calls('stop_dictation')).length, 1, 'the microphone is closed');
  assert.equal((await calls('copy_text')).length, 0, 'the clipboard is untouched');
  assert.equal((await calls('set_hud')).at(-1).args.visible, false, 'the overlay goes away');
  await expect.poll(() => escapeIsOurs(page)).toBe(false);
}

export default {
  feature: 'dictation.md',
  options: { ...onDevice, userAgent: MAC },
  async run(app) {
    const { page, shot, calls } = app;
    await cancelAfterASentence(app);
    assert.deepEqual(await typed(app), [
      { backspaces: 0, text: 'Delete.' },
      { backspaces: 7, text: '' },
    ]);

    await app.pressShortcut(SHORTCUT);
    await expect(stopButton(page)).toBeVisible();
    await app.emit('dictation', { type: 'final', text: 'Kalsın.', translation: 'Keep this.' });
    await app.pressShortcut(SHORTCUT);
    await expect(page.getByRole('region', { name: 'Latest result' }).getByText('Keep this.')).toBeVisible();
    await expect.poll(() => escapeIsOurs(page)).toBe(false);
    await shot('next-dictation-is-delivered');
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Keep this.']);
    await expect(page.getByText('Delete.')).toHaveCount(0);

    const windows = await app.open('cancel-with-esc-on-windows', { ...onDevice, userAgent: WINDOWS });
    await cancelAfterASentence(windows);
    assert.deepEqual(await typed(windows), [{ backspaces: 0, text: 'Delete.' }], 'nothing is erased where a user who took over goes unnoticed');
    assert.deepEqual(await windows.finish(), []);
  },
};
