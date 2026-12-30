import assert from 'node:assert/strict';
import { dictate, ready } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: ready,
  async run(app) {
    const { page, shot, requests } = app;
    await page.getByTitle('Settings').click();
    await page.getByRole('button', { name: /Turkish/ }).click();
    await page.getByRole('option', { name: /German/ }).click();
    await page.getByRole('button', { name: /^Save/ }).click();
    await shot('saved');
    await page.reload();
    await dictate(app);
    const audio = requests.find((request) => request.path.endsWith('/transcriptions'));
    assert.match(audio.body, /name="language"\s+de/);
  },
};
