import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { onDevice } from '../steps.mjs';

async function choose(page, menu, search, option) {
  await page.getByRole('button', { name: menu }).click();
  await expect(page.locator('input[role=combobox]')).toBeFocused();
  await page.keyboard.type(search);
  await page.getByRole('option', { name: option }).click();
}

export default {
  feature: 'settings.md',
  options: onDevice,
  async run(app) {
    const { page, shot, calls } = app;
    await page.getByRole('button', { name: 'Settings' }).click();
    await choose(page, /^App language/, 'turk', /Türkçe/);
    await expect(page.getByRole('heading', { name: 'Ayarlar', exact: true })).toBeVisible();
    await shot('turkish-settings');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Ayarlar' })).toBeVisible();
    await expect(page.getByText("İngilizce'ye çevir").or(page.getByText('İngilizceye çevir')).first()).toBeVisible();
    await shot('turkish-after-reload');
    const labels = (await calls('translate_menu')).at(-1).args.labels;
    assert.match(labels.open, /Voice Prompt/);
    assert.notEqual(labels.open, 'Open Voice Prompt');

    await page.getByRole('button', { name: 'Ayarlar' }).click();
    await choose(page, /^Uygulama dili/, 'العربية', /العربية/);
    await expect(page.locator('html[dir=rtl][lang=ar]')).toHaveCount(1);
    await shot('arabic-settings');
    await page.getByRole('button').first().click();
    await shot('arabic-main');
  },
};
