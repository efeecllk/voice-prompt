import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { dictate, onDevice } from '../steps.mjs';

export default {
  feature: 'settings.md',
  options: { settings: { ...onDevice.settings, voiceCommands: false } },
  async run(app) {
    const { page, shot, calls } = app;
    const hints = async () => (await calls('start_dictation')).at(-1).args.phrases;
    const openSettings = () => page.getByRole('button', { name: 'Settings', exact: true }).click();
    const back = () => page.getByRole('button', { name: 'Back', exact: true }).click();
    const word = page.getByRole('textbox', { name: 'My words' });
    const remove = (name) => page.getByRole('button', { name: `Remove “${name}”` });

    await dictate(app);
    assert.deepEqual(await hints(), [], 'no words yet, and voice commands are off');

    await openSettings();
    await word.fill('supabase');
    await word.press('Enter');
    await expect(remove('supabase')).toBeVisible();
    await expect(word).toHaveValue('');
    await word.fill('  Jean   Dupont ');
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await word.fill('C++');
    await word.press('Enter');
    await word.fill('C');
    await word.press('Enter');
    await expect(remove('C')).toBeVisible();
    await word.fill('Supabase');
    await word.press('Enter');
    await expect(remove('Supabase')).toBeVisible();
    await expect(remove('supabase')).toHaveCount(1);
    await word.fill('   ');
    await word.press('Enter');
    await expect(page.getByRole('button', { name: /^Remove/ })).toHaveCount(4);
    await word.scrollIntoViewIfNeeded();
    await shot('my-words');

    await page.reload();
    await dictate(app);
    assert.deepEqual(await hints(), ['Supabase', 'C', 'C++', 'Jean Dupont'], 'the words survive a restart, newest first');

    await openSettings();
    await remove('C').click();
    await page.getByRole('switch', { name: 'Voice commands' }).click();
    await back();
    await dictate(app);
    const both = await hints();
    assert.deepEqual(both.slice(0, 3), ['Supabase', 'C++', 'Jean Dupont'], 'a removed word is gone');
    assert.ok(both.includes('by the way'), 'the command phrases are still sent');

    await page.getByRole('button', { name: /^Voice commands/ }).click();
    await page.getByRole('button', { name: /\/usage/ }).click();
    await page.getByRole('button', { name: 'Say it' }).click();
    await page.getByRole('button', { name: 'Stop' }).click();
    assert.deepEqual(await hints(), ['Supabase', 'C++', 'Jean Dupont'], 'speaking into a field uses them too');
    await back();

    await openSettings();
    await page.getByRole('radio', { name: /^Cloud/ }).click();
    await expect(word).toHaveCount(0);
  },
};
