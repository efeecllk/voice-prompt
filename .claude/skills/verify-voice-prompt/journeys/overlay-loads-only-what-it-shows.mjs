import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice } from '../steps.mjs';

const controls = (page) =>
  page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => name).filter((name) => name.includes('headlessui')));

export default {
  feature: 'dictation.md',
  options: onDevice,
  async run(app) {
    await expect(app.page.getByRole('button', { name: 'Settings' })).toBeVisible();
    assert.notDeepEqual(await controls(app.page), [], 'the main window should load the controls library');

    const hud = await app.open('light-overlay', { window: 'hud', viewport: { width: 440, height: 160 } });
    await expect.poll(async () => (await hud.calls('plugin:event|listen')).length).toBeGreaterThan(1);
    for (const [state, label] of [['done', 'Done'], ['error', 'Something went wrong']]) {
      await hud.emit('hud-state', { state, dark: true, text: 'Fix the login page' });
      await expect(hud.page.getByRole('status')).toHaveText(label);
      await hud.page.getByRole('button', { name: 'Settings' }).click();
      await hud.shot(state);
    }
    assert.equal((await hud.calls('open_settings')).length, 2);
    assert.deepEqual(await controls(hud.page), [], 'the overlay loads the controls library it does not use');
    assert.deepEqual(await hud.finish(), []);
  },
};
