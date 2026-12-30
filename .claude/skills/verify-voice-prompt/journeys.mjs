import assert from 'node:assert/strict';
import { expect } from './expect.mjs';
import { API_KEY } from './app.mjs';

const SHORTCUT = 'CommandOrControl+Shift+Space';
const ready = { apiKey: API_KEY, settings: { onboardingDone: true } };

const recordButton = (page) => page.locator('p', { hasText: /Click to record|Recording\.\.\./ }).locator('xpath=preceding-sibling::div//button');

async function dictate({ page }) {
  await recordButton(page).click();
  await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
  await recordButton(page).click();
  await expect(page.getByText('Click to record')).toBeVisible();
}

export const journeys = {
  'onboarding-first-run': {
    feature: 'onboarding.md',
    async run(app) {
      const { page, shot } = app;
      await expect(page.getByRole('heading', { name: 'Connect OpenAI' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
      await page.getByPlaceholder('sk-...').fill('sk-wrong');
      await page.getByRole('button', { name: 'Continue' }).click();
      await expect(page.getByText('OpenAI rejected this key')).toBeVisible();
      await shot('rejected-key');
      await page.getByPlaceholder('sk-...').fill(API_KEY);
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('button', { name: 'Allow microphone' }).click();
      await expect(page.getByText('Microphone allowed')).toBeVisible();
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('button', { name: "Skip, I'll only copy results" }).click();
      await shot('done');
      await page.getByRole('button', { name: 'Start using Voice Prompt' }).click();
      await expect(page.getByText('Click to record')).toBeVisible();
      await page.reload();
      await expect(page.getByText('Click to record')).toBeVisible();
      await shot('after-reload');
    },
    options: { accessibility: false },
  },

  'dictate-with-button': {
    feature: 'dictation.md',
    options: ready,
    async run(app) {
      const { page, shot, requests, calls } = app;
      await recordButton(page).click();
      await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
      await shot('recording');
      await recordButton(page).click();
      await expect(page.getByText('Find the bug on the login page').first()).toBeVisible();
      await expect(page.getByText('Giriş sayfasındaki hatayı bul').first()).toBeVisible();
      await shot('result');
      const [audio, chat] = requests;
      assert.equal(audio.path, '/v1/audio/transcriptions');
      assert.match(audio.body, /name="language"\s+tr/);
      assert.deepEqual(await app.uploads(), ['RIFF-verify-audio']);
      assert.equal(JSON.parse(chat.body).messages[1].content, 'Giriş sayfasındaki hatayı bul');
      assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Find the bug on the login page']);
    },
  },

  'dictate-with-shortcut-and-space': {
    feature: 'dictation.md',
    options: ready,
    async run(app) {
      const { page, shot, calls } = app;
      await expect(page.getByText('Click to record')).toBeVisible();
      await app.pressShortcut(SHORTCUT);
      await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
      await app.pressShortcut(SHORTCUT);
      await expect(page.getByText('Click to record')).toBeVisible();
      await page.keyboard.press('Space');
      await expect(page.getByText('Recording... (click to stop)')).toBeVisible();
      await page.keyboard.press('Space');
      await expect(page.getByText('Click to record')).toBeVisible();
      await shot('after-both');
      assert.equal((await calls('copy_text')).length, 2);
    },
  },

  'dictation-failures-recover': {
    feature: 'dictation.md',
    options: ready,
    async run(app) {
      const { page, shot, openai, calls } = app;
      openai.failWith = 'The server had an error';
      await dictate(app);
      await expect(page.getByText('The server had an error')).toBeVisible();
      await shot('api-error');
      openai.failWith = null;
      openai.transcript = { text: '   ' };
      await dictate(app);
      await expect(page.getByText('Could not transcribe audio')).toBeVisible();
      await app.failMicrophone('No microphone found');
      await recordButton(page).click();
      await expect(page.getByText('No microphone found')).toBeVisible();
      await shot('no-microphone');
      assert.equal((await calls('copy_text')).length, 0);
      await app.failMicrophone(null);
      openai.transcript = { text: 'Tekrar dene' };
      await dictate(app);
      await expect(page.getByText('Tekrar dene').first()).toBeVisible();
      await expect(page.getByText('No microphone found')).toBeHidden();
    },
  },

  'no-key-blocks-recording': {
    feature: 'dictation.md',
    options: { settings: { onboardingDone: true } },
    async run(app) {
      const { page, shot, calls } = app;
      await expect(page.getByText('Please add your OpenAI API key in Settings')).toBeVisible();
      await app.pressShortcut(SHORTCUT);
      await expect(page.getByText('Add your OpenAI API key in Settings first')).toBeVisible();
      await shot('blocked');
      assert.equal((await calls('start_recording')).length, 0);
    },
  },

  'settings-language-reaches-openai': {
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
  },

  'history-keeps-and-clears': {
    feature: 'history.md',
    options: ready,
    async run(app) {
      const { page, shot } = app;
      await dictate(app);
      await page.reload();
      const row = page.getByTitle('Copy English');
      await expect(row).toHaveCount(1);
      await page.getByTitle('Add to favorites').click();
      await page.getByRole('button', { name: /Favorites/ }).click();
      await expect(row).toHaveCount(1);
      await shot('favorite');
      await page.getByTitle('Remove from favorites').click();
      await expect(page.getByText('No favorites yet')).toBeVisible();
      await page.getByRole('button', { name: /^History/ }).click();
      await page.getByRole('button', { name: /Clear/ }).click();
      await expect(row).toHaveCount(0);
      await shot('cleared');
    },
  },
};
