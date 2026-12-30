import { expect } from '../expect.mjs';
import { dictate, ready } from '../steps.mjs';

export default {
  feature: 'history.md',
  options: ready,
  async run(app) {
    const { page, shot } = app;
    await dictate(app);
    await page.reload();
    const history = page.getByRole('region', { name: 'History' });
    const row = history.getByRole('listitem');
    await expect(row).toHaveCount(1);
    await row.hover();
    await row.getByRole('button', { name: 'Favorite' }).click();
    await history.getByRole('button', { name: 'Favorites' }).click();
    await expect(row).toHaveCount(1);
    await shot('favorite');
    await row.hover();
    await row.getByRole('button', { name: 'Favorite' }).click();
    await expect(history.getByText('Star a result to keep it here.')).toBeVisible();
    await history.getByRole('button', { name: 'Recent' }).click();
    await history.getByRole('button', { name: 'Clear' }).click();
    await expect(history).toHaveCount(0);
    await shot('cleared');
  },
};
