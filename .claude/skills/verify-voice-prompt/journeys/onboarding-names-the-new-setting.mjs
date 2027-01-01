import { expect } from '../expect.mjs';
import { skipIntro } from '../steps.mjs';

const NEW_NAME = 'macOS 27.3 or later: open System & App Protection Override, click + and add Voice Prompt.';

export default {
  feature: 'onboarding.md',
  options: { accessibility: false },
  async run(app) {
    const { page, shot } = app;
    await skipIntro(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByText('Lets it type at your cursor')).toBeVisible();
    await expect(page.getByText(NEW_NAME)).toBeVisible();
    await shot('permissions');
  },
};
