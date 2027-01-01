import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

if (process.platform !== 'linux') {
  console.error('The native smoke test needs WebKitWebDriver, which only exists on Linux. CI runs it.');
  process.exit(2);
}

const root = new URL('../../../', import.meta.url).pathname;
const binary = process.argv[2] ?? join(root, 'src-tauri/target/debug/voice-prompt');
const evidence = join(root, '.verify/native');
await mkdir(evidence, { recursive: true });
const home = await mkdtemp(join(tmpdir(), 'voice-prompt-'));

const PORT = 4455;
const driver = spawn('WebKitWebDriver', [`--port=${PORT}`], {
  stdio: 'inherit',
  env: { ...process.env, HOME: home, XDG_DATA_HOME: join(home, 'data'), XDG_CONFIG_HOME: join(home, 'config'), TAURI_AUTOMATION: 'true', TAURI_WEBVIEW_AUTOMATION: 'true' },
});

async function call(method, path, body) {
  const response = await fetch(`http://127.0.0.1:${PORT}${path}`, {
    method,
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const { value } = await response.json();
  if (!response.ok) throw new Error(`${path}: ${value.error}: ${value.message}`);
  return value;
}

async function until(what, check) {
  let last;
  for (let i = 0; i < 100; i++) {
    try {
      last = await check();
      if (last) return last;
    } catch (error) {
      last = error;
    }
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}. Last: ${last}`);
}

async function launch() {
  const { sessionId } = await call('POST', '/session', {
    capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary, args: [] } } },
  });
  const path = `/session/${sessionId}`;
  await call('POST', `${path}/timeouts`, { script: 15_000 });
  return {
    state: () =>
      call('POST', `${path}/execute/sync`, {
        script: 'return { url: location.href, ready: document.readyState, visibility: document.visibilityState, text: document.body.innerText }',
        args: [],
      }),
    text: () => call('POST', `${path}/execute/sync`, { script: 'return document.body.innerText', args: [] }),
    press: (label) =>
      call('POST', `${path}/execute/sync`, {
        script: 'Array.from(document.querySelectorAll("button")).find((button) => button.innerText === arguments[0]).click()',
        args: [label],
      }),
    invoke: (command, args = {}) =>
      call('POST', `${path}/execute/async`, {
        script: `const [command, args, done] = arguments;
          window.__TAURI_INTERNALS__.invoke(command, args).then((ok) => done({ ok }), (error) => done({ error: String(error) }));`,
        args: [command, args],
      }),
    shot: async (name) =>
      writeFile(join(evidence, `${name}.png`), Buffer.from(await call('GET', `${path}/screenshot`), 'base64')),
    quit: () => call('DELETE', path),
  };
}

let app;
try {
  await until('WebKitWebDriver', () => call('GET', '/status'));

  app = await launch();
  await until('the introduction', async () => (await app.text()).includes('Your words land at your cursor.'));
  await app.shot('introduction');
  await app.press('Skip for now');
  await until('onboarding', async () => (await app.text()).includes('Speak, and it types'));
  await sleep(1000);
  await app.shot('first-run');

  const terminals = await app.invoke('detect_terminals');
  assert.ok(terminals.ok?.some((terminal) => terminal.id === 'xterm'), JSON.stringify(terminals));
  assert.equal((await app.invoke('stop_recording')).error, 'Not recording');
  assert.match((await app.invoke('not_a_command')).error, /not found/);

  const store = (await app.invoke('plugin:store|load', { path: 'settings.json' })).ok;
  await app.invoke('plugin:store|set', { rid: store, key: 'apiKey', value: 'sk-verify-not-a-real-key' });
  assert.equal((await app.invoke('plugin:store|save', { rid: store })).error, undefined);
  await app.quit();
  await sleep(1000);

  app = await launch();
  await until('the main view with the saved key', async () => (await app.text()).includes('Voice commands'));
  await app.shot('second-run');
  await app.quit();
  console.log('PASS  native-smoke');
} catch (error) {
  console.error(`FAIL  native-smoke\n      ${error.stack}`);
  if (app) {
    console.error(await app.state().catch(String));
    console.error('store:', await app.invoke('plugin:store|load', { path: 'settings.json' }).catch(String));
    await app.shot('failure').catch(() => {});
  }
  process.exitCode = 1;
} finally {
  driver.kill();
}
