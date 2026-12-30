import { expect } from '../expect.mjs';
import { cloudSettings, dictate, ready } from '../steps.mjs';

const pastResults = Array.from({ length: 20 }, (_, i) => ({
  id: `past-${i}`,
  turkishText: `Eski kayıt ${i}`,
  englishText: `Old result ${i}`,
  timestamp: 1_700_000_000_000 - i,
  isFavorite: i === 19,
}));

export default {
  feature: 'history.md',
  options: { ...ready, settings: { ...cloudSettings, history: pastResults } },
  async run(app) {
    const { page, shot } = app;
    const rows = page.getByRole('region', { name: 'History' }).getByRole('listitem');
    await expect(rows).toHaveCount(20);
    await dictate(app);
    await dictate(app);
    await page.reload();
    await expect(page.getByText('Old result 17')).toBeVisible();
    await expect(page.getByText('Old result 18')).toHaveCount(0);
    await expect(rows).toHaveCount(21);
    await page.getByRole('button', { name: 'Favorites' }).click();
    await expect(rows).toHaveCount(1);
    await expect(page.getByText('Old result 19')).toBeVisible();
    await shot('old-favorite-kept');
  },
};
