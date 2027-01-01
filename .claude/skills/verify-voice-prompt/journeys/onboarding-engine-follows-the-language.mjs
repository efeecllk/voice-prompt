import { expect } from '../expect.mjs';
import { appleLacksUzbek, skipIntro, speak } from '../steps.mjs';

export default {
  feature: 'onboarding.md',
  options: { settings: { sourceLanguage: 'tr', engine: 'local', mode: 'translate' } },
  async run(app) {
    const { page, shot } = app;
    await skipIntro(page);
    await appleLacksUzbek(page);
    await page.getByRole('button', { name: 'Speech engine' }).click();
    const recommended = (name) => page.getByRole('radio', { name: `${name} Recommended` });
    await expect(recommended('Apple')).toBeChecked();
    await speak(page, 'Uzbek');
    await expect(recommended('TinyASR')).toBeChecked();
    await shot('uzbek');
    await speak(page, 'Turkish');
    await expect(recommended('Apple')).toBeChecked();

    await page.getByRole('radio', { name: 'TinyASR' }).click();
    await speak(page, 'German');
    await expect(recommended('Apple')).toBeVisible();
    await expect(page.getByRole('radio', { name: 'TinyASR' })).toBeChecked();
    await shot('own-choice-kept');
  },
};
