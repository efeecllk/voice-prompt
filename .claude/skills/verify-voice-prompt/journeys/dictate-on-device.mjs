import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, onDevice, stopButton } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: onDevice,
  async run(app) {
    const { page, shot, calls, requests } = app;
    await expect(page.getByRole('button', { name: 'On-device' })).toBeVisible();
    await app.leaveWindow();
    await app.pressShortcut(SHORTCUT);
    await expect(stopButton(page)).toBeVisible();
    await app.emit('dictation', { type: 'partial', text: 'giriş sayfası' });
    await app.emit('dictation', { type: 'preview', translation: 'login page' });
    await expect(page.getByText('login page').first()).toBeVisible();
    await shot('live');
    await app.emit('dictation', { type: 'final', text: 'Giriş sayfasını düzelt.', translation: 'Fix the login page.' });
    await app.pressShortcut(SHORTCUT);
    await expect(page.getByRole('region', { name: 'Latest result' }).getByText('Fix the login page.')).toBeVisible();
    assert.deepEqual((await calls('type_text')).map((call) => call.args.text), ['Fix the login page.']);
    assert.deepEqual(requests, [], 'on-device speech stays on the device');
  },
};
