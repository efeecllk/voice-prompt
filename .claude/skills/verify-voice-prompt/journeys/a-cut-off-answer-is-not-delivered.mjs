import assert from 'node:assert/strict';
import { API_KEY } from '../app.mjs';
import { expect } from '../expect.mjs';
import { dictate, ready } from '../steps.mjs';

const SPOKEN = 'Giriş sayfasındaki hatayı bul';
const HALF = 'Find the bug on the';
const WHOLE = 'Find the bug on the login page';

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    const { page, shot, openai, calls } = app;
    const alert = page.getByRole('alert');
    const latest = page.getByRole('region', { name: 'Latest result' });
    const copied = async () => (await calls('copy_text')).map((call) => call.args.text);
    const answerWith = async (path, json) => {
      await page.unroute(path);
      await page.route(path, (route) => route.fulfill({ json, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }));
    };
    const chat = (content, finish_reason) => answerWith('**/chat/completions', { choices: [{ message: { content }, finish_reason }] });
    const claude = (text, stop_reason) => answerWith('**/v1/messages', { content: [{ type: 'text', text }], stop_reason });

    await chat(HALF, 'length');
    await dictate(app);
    await expect(alert).toHaveText('OpenAI stopped before its answer was complete. The text so far was copied.');
    await expect(latest.getByText(HALF)).toBeHidden();
    assert.deepEqual(await copied(), [SPOKEN]);
    await shot('openai-cut-off');

    await chat(WHOLE, 'stop');
    await dictate(app);
    await expect(latest.getByText(WHOLE)).toBeVisible();
    await expect(alert).toBeHidden();
    assert.deepEqual(await copied(), [SPOKEN, WHOLE]);

    openai.hosts = ['api.openai.com', 'api.anthropic.com'];
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByLabel(/^(Translation and templates|Prompt templates)$/).selectOption('Claude');
    const form = page.locator('form').filter({ hasText: 'Claude API key' });
    await form.getByLabel('Claude API key').fill(API_KEY);
    await form.getByRole('button', { name: 'Save' }).click();
    await expect(form.getByRole('button', { name: 'Saved' })).toBeVisible();
    await page.getByRole('button', { name: 'Back' }).click();

    await claude(HALF, 'max_tokens');
    await dictate(app);
    await expect(alert).toHaveText('Claude stopped before its answer was complete. The text so far was copied.');
    await expect(latest.getByText(HALF)).toBeHidden();
    assert.deepEqual(await copied(), [SPOKEN, WHOLE, SPOKEN]);
    await shot('claude-cut-off');

    await claude(WHOLE, 'end_turn');
    await dictate(app);
    await expect(latest.getByText(WHOLE)).toBeVisible();
    await expect(alert).toBeHidden();
    assert.deepEqual(await copied(), [SPOKEN, WHOLE, SPOKEN, WHOLE]);
  },
};
