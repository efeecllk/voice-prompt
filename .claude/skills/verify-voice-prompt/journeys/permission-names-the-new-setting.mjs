import { expect } from '../expect.mjs';
import { onDevice } from '../steps.mjs';

const NEW_NAME = 'macOS 27.3 or later: open System & App Protection Override, click + and add Voice Prompt.';
const history = [{ id: 'past', turkishText: 'merhaba', englishText: 'hello', timestamp: 1_700_000_000_000 }];

export default {
  feature: 'settings.md',
  options: { accessibility: false, settings: { ...onDevice.settings, history } },
  async run(app) {
    const { page, shot } = app;
    await expect(page.getByText(/macOS needs your permission/)).toContainText(NEW_NAME);

    await app.failPaste('accessibility');
    const row = page.getByRole('region', { name: 'History' }).getByRole('listitem');
    await row.hover();
    await row.getByRole('button', { name: 'Insert at your cursor' }).click();
    await expect(page.getByRole('alert')).toContainText('allow Voice Prompt under Accessibility first');
    await expect(page.getByRole('alert')).toContainText(NEW_NAME);
    await shot('main');

    await page.getByRole('button', { name: 'Settings' }).click();
    const blocked = page.getByText(/macOS blocks typing until you allow this/);
    await blocked.scrollIntoViewIfNeeded();
    await expect(blocked).toContainText(NEW_NAME);
    await shot('settings');
  },
};
