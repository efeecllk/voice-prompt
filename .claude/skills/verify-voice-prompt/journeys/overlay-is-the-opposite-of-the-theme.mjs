import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, onDevice } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: { ...onDevice, colorScheme: 'dark' },
  async run(app) {
    const { page, calls, open } = app;
    await expect(page.locator('html.dark')).toHaveCount(1);
    await app.pressShortcut(SHORTCUT);
    await expect.poll(async () => (await calls('plugin:event|emit')).length).toBeGreaterThan(0);
    const [{ args }] = await calls('plugin:event|emit');
    assert.deepEqual(args, { event: 'hud-state', payload: { state: 'listening', text: '', dark: true, language: 'en' } });

    const hud = await open('overlay', { window: 'hud', viewport: { width: 440, height: 160 } });
    await expect.poll(async () => (await hud.calls('plugin:event|listen')).length).toBeGreaterThan(1);
    const card = hud.page.locator('#root > div > div');
    for (const [dark, colour] of [[true, 'rgb(255, 255, 255)'], [false, 'rgb(20, 23, 29)']]) {
      for (const [state, label] of [['listening', 'Listening'], ['processing', 'Finishing'], ['done', 'Done']]) {
        await hud.emit('hud-state', { state, dark, text: 'Fix the login page' });
        await expect(hud.page.getByRole('status')).toHaveText(label);
        await expect(card).toHaveCSS('background-color', colour);
        await hud.shot(`${dark ? 'dark' : 'light'}-theme-${state}`);
      }
    }
    assert.deepEqual(await hud.finish(), []);
  },
};
