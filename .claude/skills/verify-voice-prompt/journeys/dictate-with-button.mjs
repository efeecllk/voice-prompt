import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { ready, recordButton } from '../steps.mjs';

export default {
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
};
