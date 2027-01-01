import { expect } from '../expect.mjs';

export default {
  feature: 'onboarding.md',
  async run(app) {
    const { page, shot } = app;
    const next = page.getByRole('button', { name: 'Continue' });
    await expect(page.getByRole('heading', { name: 'Voice Prompt' })).toBeVisible();
    await expect(page.getByText('Your words land at your cursor.')).toBeVisible();
    await expect(page.getByText('Fix the bug on the login page')).toBeVisible();
    await expect(page.getByText('page', { exact: true })).toHaveCSS('opacity', '1');
    await shot('speak');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await next.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Voice commands' })).toBeVisible();
    await expect(next).toBeFocused();
    await expect(page.getByText('/compact', { exact: true })).toHaveCSS('opacity', '1');
    await expect(page.getByText('Say “plan mode” to type /plan.')).toBeVisible();
    await shot('commands');

    await next.click();
    await expect(page.getByRole('heading', { name: 'Speak your language, get English' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip for now' })).toBeHidden();
    await shot('english');

    await next.click();
    await expect(page.getByText('I speak')).toBeVisible();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Allow' }).first().click();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Start using it' }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Start dictation' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Voice commands' })).toHaveCount(0);
  },
};
