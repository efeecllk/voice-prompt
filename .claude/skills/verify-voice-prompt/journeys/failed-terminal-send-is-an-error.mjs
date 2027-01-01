import assert from 'node:assert/strict';
import { expect } from '../expect.mjs';
import { dictate, ready } from '../steps.mjs';

const failSending = (page, error) =>
  page.evaluate((reason) => {
    const native = window.__TAURI_INTERNALS__;
    window.__invoke ??= native.invoke;
    native.invoke = async (command, args) => {
      const answer = await window.__invoke(command, args);
      if (command === 'send_to_terminal' && reason) throw reason;
      return answer;
    };
  }, error);

const lastHud = async (calls) => (await calls('plugin:event|emit')).at(-1).args.payload;

export default {
  feature: 'dictation.md',
  options: {
    ...ready,
    settings: { ...ready.settings, typeAtCursor: false, autoPaste: true, autoSubmit: true, targetTerminal: 'ghostty' },
  },
  async run(app) {
    const { page, shot, calls } = app;
    const alert = page.getByRole('alert');

    await failSending(page, "Application 'Ghostty' not found among running apps");
    await dictate(app);
    await expect(alert).toHaveText(
      "The text was copied but not inserted: Application 'Ghostty' not found among running apps"
    );
    assert.equal((await lastHud(calls)).state, 'error');
    const states = (await calls('plugin:event|emit')).map((call) => call.args.payload.state);
    assert.ok(!states.includes('done'), 'the overlay said Done before the error');
    assert.equal((await calls('copy_text')).at(-1).args.text, 'Find the bug on the login page');
    await shot('terminal-closed');

    await failSending(page, 'accessibility');
    await dictate(app);
    await expect(alert).toContainText('The text was copied but not inserted. Allow Voice Prompt in System Settings');
    await expect(alert).toContainText('System & App Protection Override');
    assert.ok((await calls('check_accessibility')).some((call) => call.args.prompt), 'macOS was not asked for permission');
    await shot('needs-permission');

    await failSending(page, null);
    await dictate(app);
    await expect(alert).toBeHidden();
    assert.equal((await lastHud(calls)).state, 'done');
    assert.deepEqual((await calls('send_to_terminal')).at(-1).args, { terminal: 'ghostty', autoSubmit: true });
    await shot('sent');
  },
};
