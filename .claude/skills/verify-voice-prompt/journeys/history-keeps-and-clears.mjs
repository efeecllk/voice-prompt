import { expect } from '../expect.mjs';
import { dictate, ready } from '../steps.mjs';

export default {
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
};
