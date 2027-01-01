import { expect } from '../expect.mjs';

export default {
  feature: 'onboarding.md',
  options: {
    settings: { appLanguage: 'tr', sourceLanguage: 'tr' },
    engine: {
      local: { supported: false, installed: false, translation: 'unsupported' },
      tinyasr: { supported: true, installed: true, translation: 'unsupported' },
    },
  },
  async run(app) {
    const { page, shot, open } = app;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const next = page.getByRole('button', { name: 'Devam' });
    await expect(page.getByText('Giriş sayfasındaki hatayı düzelt')).toBeVisible();
    await shot('turkish-speak');
    await next.click();
    await expect(page.getByText('/plan yazdırmak için “plan modu” deyin.')).toBeVisible();
    await shot('turkish-commands');
    await next.click();
    await expect(page.getByText('Konuştuğum dil')).toBeVisible();

    const arabic = await open('intro-arabic', { settings: { appLanguage: 'ar', sourceLanguage: 'ar' } });
    await arabic.page.emulateMedia({ reducedMotion: 'reduce' });
    const onward = arabic.page.getByRole('button', { name: 'متابعة' });
    await expect(arabic.page.getByText('أصلح الخطأ في صفحة تسجيل الدخول')).toBeVisible();
    await arabic.shot('speak');
    await onward.click();
    await arabic.shot('commands');
    await onward.click();
    await expect(arabic.page.getByText('Fix the bug on the login page')).toBeVisible();
    await arabic.shot('english');
    const problems = await arabic.finish();
    if (problems.length) throw new Error(problems.join('\n'));
  },
};
