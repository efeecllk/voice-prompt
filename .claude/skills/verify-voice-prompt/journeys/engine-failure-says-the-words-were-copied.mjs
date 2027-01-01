import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice, startButton, stopButton } from '../steps.mjs';

const hangOnStop = (page) =>
  page.evaluate(() => {
    const native = window.__TAURI_INTERNALS__;
    const { invoke } = native;
    native.invoke = async (command, args) => (command === 'stop_dictation' ? null : invoke(command, args));
  });

export default {
  feature: 'dictation.md',
  options: onDevice,
  async run(app) {
    const { page, shot, calls } = app;
    const alert = page.getByRole('alert');
    const copied = async () => (await calls('copy_text')).map((call) => call.args.text);
    const lastHud = async () => (await calls('plugin:event|emit')).at(-1).args.payload;
    const say = async (text, translation) => {
      await startButton(page).click();
      await expect(stopButton(page)).toBeVisible();
      await app.emit('dictation', { type: 'final', text, translation });
    };

    const stopped = 'The speech engine stopped unexpectedly. The text so far was copied.';
    await say('Giriş sayfasını düzelt.', 'Fix the login page.');
    await app.emit('dictation', { type: 'error', message: 'The speech engine stopped unexpectedly' });
    await expect(alert).toHaveText(stopped);
    assert.deepEqual(await copied(), ['Fix the login page.']);
    assert.equal((await lastHud()).text, stopped);
    await shot('engine-stopped');

    const hung = 'Speech recognition did not finish. The text so far was copied.';
    await page.clock.install();
    await hangOnStop(page);
    await say('Testleri çalıştır.', 'Run the tests.');
    await expect(alert).toBeHidden();
    await stopButton(page).click();
    await expect(startButton(page)).toBeDisabled();
    await page.clock.fastForward('00:36');
    await expect(alert).toHaveText(hung);
    assert.deepEqual(await copied(), ['Fix the login page.', 'Run the tests.']);
    assert.equal((await lastHud()).text, hung);
    await shot('engine-hung');
  },
};
