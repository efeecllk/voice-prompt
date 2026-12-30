import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { ready, startButton, stopButton } from '../steps.mjs';

export default {
  feature: 'dictation.md',
  options: ready,
  async run(app) {
    const { page, shot, requests, calls } = app;
    await startButton(page).click();
    await expect(stopButton(page)).toBeVisible();
    await shot('recording');
    await stopButton(page).click();
    const result = page.getByRole('region', { name: 'Latest result' });
    await expect(result.getByText('Find the bug on the login page')).toBeVisible();
    await expect(result.getByText('Giriş sayfasındaki hatayı bul')).toBeVisible();
    await shot('result');
    const [audio, chat] = requests;
    assert.equal(audio.path, '/v1/audio/transcriptions');
    assert.match(audio.body, /name="languages\[\]"\s+tr/);
    assert.deepEqual(await app.uploads(), ['RIFF-verify-audio']);
    assert.equal(JSON.parse(chat.body).messages[1].content, 'Giriş sayfasındaki hatayı bul');
    assert.deepEqual((await calls('copy_text')).map((call) => call.args.text), ['Find the bug on the login page']);
  },
};
