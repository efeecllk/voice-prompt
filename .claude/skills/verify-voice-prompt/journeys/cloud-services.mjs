import assert from 'node:assert/strict';
import { API_KEY } from '../app.mjs';
import { expect } from '../expect.mjs';
import { dictate, ready, startButton } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: ready,
  async run(app) {
    const { page, shot, openai, requests } = app;
    openai.hosts = ['api.groq.com', 'api.anthropic.com', 'generativelanguage.googleapis.com'];
    const text = page.getByLabel(/^(Translation and templates|Prompt templates)$/);
    const save = async (name) => {
      const form = page.locator('form').filter({ hasText: `${name} API key` });
      await form.getByRole('textbox').or(form.getByLabel(`${name} API key`)).first().fill(API_KEY);
      await form.getByRole('button', { name: 'Save' }).click();
      await expect(form.getByRole('button', { name: 'Saved' })).toBeVisible();
    };
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel('Speech to text').selectOption('Groq');
    await save('Groq');
    await text.selectOption('Claude');
    await save('Claude');
    await shot('groq-and-claude');
    await page.reload();
    await dictate(app);
    const [audio, message] = requests.filter((request) => !request.path.endsWith('/models'));
    assert.equal(audio.host, 'api.groq.com');
    assert.match(audio.body, /whisper-large-v3-turbo/);
    assert.match(audio.body, /name="language"\s+tr/);
    assert.equal(message.host, 'api.anthropic.com');
    assert.equal(JSON.parse(message.body).model, 'claude-haiku-5-5');
    await expect(page.getByText('Find the bug on the login page').first()).toBeVisible();

    await page.getByRole('button', { name: 'Settings' }).click();
    await text.selectOption('Gemini');
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.getByText('Gemini needs an API key before you can speak.')).toBeVisible();
    await page.getByRole('button', { name: 'Add key' }).click();
    await expect(page.getByLabel('Gemini API key')).toBeFocused();
    await save('Gemini');
    await page.getByRole('button', { name: 'Back' }).click();
    await dictate(app);
    assert.equal(requests.at(-1).host, 'generativelanguage.googleapis.com');
    await expect(startButton(page)).toBeEnabled();
  },
};
