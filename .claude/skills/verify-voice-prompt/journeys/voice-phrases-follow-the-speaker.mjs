import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { SHORTCUT, onDevice, stopButton } from '../steps.mjs';

async function say(app, text, translation) {
  await expect(app.page.getByRole('button', { name: 'Start dictation' })).toBeEnabled();
  await app.pressShortcut(SHORTCUT);
  await expect(stopButton(app.page)).toBeVisible();
  await app.emit('dictation', { type: 'final', text, translation });
  await app.pressShortcut(SHORTCUT);
  await expect(app.page.getByRole('button', { name: 'Start dictation' })).toBeEnabled();
  return (await app.calls('type_text')).at(-1).args.text;
}

export default {
  feature: 'voice-commands.md',
  options: { settings: { ...onDevice.settings, sourceLanguage: 'zh' } },
  async run(app) {
    const { page, shot, calls } = app;
    await app.leaveWindow();
    assert.equal(await say(app, '计划模式重新设计登录页面', 'Plan mode redesign the login page'), '/plan redesign the login page');
    assert.equal(await say(app, 'Show usage', 'Show usage'), '/usage', 'English phrases work while speaking Chinese');
    const { phrases } = (await calls('start_dictation')).at(-1).args;
    assert.ok(phrases.includes('计划模式') && phrases.includes('show usage'), 'the recogniser is told the phrases');

    await page.getByRole('button', { name: /^Voice commands/ }).click();
    await shot('chinese-phrases');
    await page.getByRole('button', { name: /\/usage/ }).click();
    const own = page.getByRole('textbox', { name: 'Your own phrase' });
    await own.fill('rewind');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('alert')).toHaveText('/rewind already uses this phrase.');
    await own.fill('how much is left');
    await page.getByRole('button', { name: 'Add' }).click();
    await expect(page.getByRole('button', { name: 'Remove “how much is left”' })).toBeVisible();
    await page.getByRole('button', { name: 'Remove “show usage”' }).click();
    await shot('own-phrase');

    await page.getByRole('button', { name: 'Say it' }).click();
    await page.getByRole('button', { name: 'Stop' }).waitFor();
    await app.emit('dictation', { type: 'final', text: 'Show yu Sage.' });
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(page.getByRole('button', { name: 'Remove “Show yu Sage”' })).toBeVisible();

    await page.getByRole('button', { name: /^Phrases in/ }).click();
    await expect(page.locator('input[role=combobox]')).toBeFocused();
    await page.keyboard.type('english');
    await page.getByRole('option', { name: 'English' }).click();
    await expect(page.getByText('计划模式')).toHaveCount(0);
    await shot('english-only');

    await page.reload();
    await app.leaveWindow();
    assert.equal(await say(app, 'How much is left', 'How much is left'), '/usage');
    assert.equal(await say(app, 'Show yu Sage', 'Show yu Sage'), '/usage');
    assert.equal(await say(app, 'Show usage', 'Show usage'), 'Show usage', 'a removed phrase is ordinary speech');
    assert.equal(await say(app, '计划模式', 'Plan mode'), 'Plan mode', 'Chinese phrases are off');
  },
};
