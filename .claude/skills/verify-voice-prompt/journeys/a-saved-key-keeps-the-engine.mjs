import assert from 'node:assert/strict';
import { API_KEY } from '../app.mjs';
import { expect } from '../expect.mjs';
import { appleLacksUzbek, speak } from '../steps.mjs';

export default {
  feature: 'onboarding.md',
  options: { apiKey: API_KEY, settings: { sourceLanguage: 'tr', engine: 'local', mode: 'dictate' } },
  async run(app) {
    const { page, shot, calls } = app;
    await expect(page.getByRole('button', { name: 'Start dictation' })).toBeEnabled();
    await appleLacksUzbek(page);
    await speak(page, 'Uzbek');
    await expect(page.getByText("On-device speech isn't available here for this language: Uzbek.")).toBeVisible();
    await shot('uzbek');
    assert.ok((await calls('engine_status')).every(({ args }) => args.engine === 'local'), 'no other engine is tried');
  },
};
