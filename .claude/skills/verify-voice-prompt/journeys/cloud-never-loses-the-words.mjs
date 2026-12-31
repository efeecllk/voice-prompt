import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { cloudSettings, dictate, ready } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: { ...ready, settings: { ...cloudSettings, sourceLanguage: 'auto', textProvider: 'groq' } },
  async run(app) {
    const { page, shot, openai, requests, calls } = app;
    await expect(page.getByText('Groq needs an API key before you can speak.')).toBeVisible();
    assert.deepEqual(requests, []);
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel(/^(Translation and templates|Prompt templates)$/).selectOption('OpenAI');
    await page.getByRole('button', { name: 'Back' }).click();
    openai.failTextWith = 'Out of credit';
    await dictate(app);
    await expect(page.getByRole('alert')).toContainText('Out of credit The text so far was copied.');
    await shot('words-kept');
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Giriş sayfasındaki hatayı bul']);
  },
};
