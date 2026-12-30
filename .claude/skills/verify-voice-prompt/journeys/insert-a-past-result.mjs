import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice } from '../steps.mjs';

const history = [{ id: 'past', turkishText: 'iki satır', englishText: 'first line\nsecond line', timestamp: 1_700_000_000_000 }];

export default {
  feature: 'history.md',
  options: { settings: { ...onDevice.settings, history } },
  async run(app) {
    const { page, shot, calls } = app;
    const row = page.getByRole('region', { name: 'History' }).getByRole('listitem');
    await row.hover();
    await shot('buttons');
    await expect(row.getByRole('button', { name: 'Send to terminal' })).toHaveCount(0);
    await row.getByRole('button', { name: 'Insert at your cursor' }).click();
    await expect(row.getByRole('button', { name: 'Inserted' })).toBeVisible();
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['first line second line']);
    assert.equal((await calls('paste_into_last_app')).length, 1);
    await app.failPaste('accessibility');
    await row.getByRole('button', { name: /Insert/ }).click();
    await expect(page.getByRole('alert')).toContainText('allow Voice Prompt under Accessibility first');
    await shot('needs-permission');
  },
};
