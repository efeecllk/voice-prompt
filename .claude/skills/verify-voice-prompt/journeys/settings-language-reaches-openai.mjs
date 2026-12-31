import assert from 'node:assert/strict';
import { dictate, ready } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: ready,
  async run(app) {
    const { page, shot, requests } = app;
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Spoken language: Turkish' }).click();
    await page.getByRole('option', { name: 'Deutsch German', exact: true }).click();
    await shot('chosen');
    await page.reload();
    await dictate(app);
    const audio = requests.find((request) => request.path.endsWith('/transcriptions'));
    assert.match(audio.body, /name="languages\[\]"\s+de/);
  },
};
