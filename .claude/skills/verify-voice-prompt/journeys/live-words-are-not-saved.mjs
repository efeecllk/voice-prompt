import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, startButton, stopButton } from '../steps.mjs';

const WORDS = 100;

export default {
  feature: 'dictation.md',
  options: onDevice,
  async run(app) {
    const { page, shot } = app;
    await page.evaluate(() => {
      window.__saves = [];
      const { setItem } = Storage.prototype;
      Storage.prototype.setItem = function (key, value) {
        if (key === 'voice-prompt-storage') window.__saves.push(value);
        return setItem.call(this, key, value);
      };
    });
    const saves = () => page.evaluate(() => window.__saves);

    await startButton(page).click();
    await expect(stopButton(page)).toBeVisible();
    const before = (await saves()).length;
    for (let word = 1; word <= WORDS; word++) {
      await app.emit('dictation', { type: 'preview', translation: `live word ${word}` });
    }
    await expect(page.getByText(`live word ${WORDS}`)).toBeVisible();
    await shot('live');
    assert.equal((await saves()).length - before, 0, `saves while ${WORDS} live results arrived`);

    await app.emit('dictation', { type: 'final', text: 'Giriş sayfasını düzelt.', translation: 'Fix the login page.' });
    await stopButton(page).click();
    await expect(page.getByRole('region', { name: 'Latest result' }).getByText('Fix the login page.')).toBeVisible();
    assert.match((await saves()).at(-1), /Fix the login page\./, 'the result itself is saved');

    await startButton(page).click();
    await expect(stopButton(page)).toBeVisible();
    await expect(page.getByRole('region', { name: 'Dictation' }).getByRole('paragraph')).toHaveText('Listening');
    await shot('next-dictation-starts-empty');
  },
};
