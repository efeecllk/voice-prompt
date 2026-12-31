import { readFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as playwright from 'playwright';
import { createServer } from 'vite';

export const ROOT = new URL('../../../', import.meta.url).pathname;
export const API_KEY = 'sk-verify-not-a-real-key';

// Runs inside the page before the app loads. It stands in for the Rust process only: the
// React code, the store and the plugin packages above it are the real ones.
function installNativeSide({ apiKey, settings, accessibility, engine, window: label }) {
  const STORE = 'verify:native-store';
  const readStore = () => JSON.parse(localStorage.getItem(STORE) ?? '{}');
  const writeStore = (value) => localStorage.setItem(STORE, JSON.stringify(value));
  if (!localStorage.getItem(STORE)) {
    writeStore(apiKey ? { apiKey } : {});
    if (settings) {
      localStorage.setItem('voice-prompt-storage', JSON.stringify({ state: settings, version: 0 }));
    }
  }

  const native = { calls: [], unknown: [], uploads: [], shortcuts: {}, micError: null, pasteError: null, startDelayMs: 0, focused: true };
  const callbacks = new Map();
  let nextId = 1;

  const listeners = new Map();
  native.emit = (event, payload) => {
    for (const [id, listener] of listeners) {
      if (listener.event === event) callbacks.get(listener.handler)?.({ event, id, payload });
    }
  };
  document.hasFocus = () => native.focused;

  const handlers = {
    'plugin:event|listen': ({ event, handler }) => {
      listeners.set(nextId, { event, handler });
      return nextId++;
    },
    'plugin:event|unlisten': ({ eventId }) => listeners.delete(eventId),
    'plugin:event|emit': ({ event, payload }) => native.emit(event, payload),
    'plugin:store|load': () => 1,
    'plugin:store|get': ({ key }) => [readStore()[key] ?? null, key in readStore()],
    'plugin:store|set': ({ key, value }) => writeStore({ ...readStore(), [key]: value }),
    'plugin:store|delete': ({ key }) => {
      const { [key]: _, ...rest } = readStore();
      writeStore(rest);
      return true;
    },
    'plugin:store|save': () => null,
    'plugin:global-shortcut|register': ({ shortcuts, handler }) => {
      for (const shortcut of shortcuts) native.shortcuts[shortcut] = handler.id;
    },
    'plugin:global-shortcut|unregister': ({ shortcuts }) => {
      for (const shortcut of shortcuts) delete native.shortcuts[shortcut];
    },
    'plugin:updater|check': () => null,
    'plugin:autostart|is_enabled': () => false,
    'plugin:shell|open': () => null,
    detect_terminals: () => [],
    check_accessibility: () => accessibility,
    copy_text: () => null,
    hide_window: () => null,
    send_to_terminal: () => null,
    open_app: () => null,
    open_settings: () => null,
    translate_menu: () => null,
    set_hud: () => null,
    resize_hud: () => null,
    type_text: () => null,
    paste: () => null,
    paste_into_last_app: () => { if (native.pasteError) throw native.pasteError; },
    engine_status: ({ engine: name }) => engine[name] ?? engine,
    start_dictation: () => new Promise((resolve) => setTimeout(resolve, native.startDelayMs)),
    stop_dictation: () => native.emit('dictation', { type: 'done' }),
    start_recording: () => {
      if (native.micError) throw native.micError;
    },
    stop_recording: () => new TextEncoder().encode('RIFF-verify-audio').buffer,
  };

  const channelIndex = {};
  native.pressShortcut = (shortcut) => {
    const id = native.shortcuts[shortcut];
    if (!id) throw new Error(`${shortcut} is not registered`);
    channelIndex[id] ??= 0;
    callbacks.get(id)({ index: channelIndex[id]++, message: { shortcut, id: 1, state: 'Pressed' } });
  };

  window.__native = native;
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label }, currentWebview: { label } },
    transformCallback: (callback) => {
      callbacks.set(nextId, callback);
      return nextId++;
    },
    unregisterCallback: (id) => callbacks.delete(id),
    invoke: async (command, args = {}) => {
      native.calls.push({ command, args: JSON.parse(JSON.stringify(args)) });
      if (!(command in handlers)) {
        native.unknown.push(command);
        throw `no such command: ${command}`;
      }
      return handlers[command](args) ?? null;
    },
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: (_, id) => listeners.delete(id) };
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia: async () => ({ getTracks: () => [] }) },
  });

  // Playwright does not report file contents of a WebKit upload, so read them here
  const send = window.fetch;
  window.fetch = async (url, init) => {
    const file = init?.body instanceof FormData ? init.body.get('file') : null;
    if (file) native.uploads.push(await file.text());
    return send(url, init);
  };
}

// A command the frontend calls has to exist in Rust, or a green run would prove nothing.
export function rustCommands() {
  const source = readFileSync(join(ROOT, 'src-tauri/src/lib.rs'), 'utf8');
  const list = source.match(/generate_handler!\[([\s\S]*?)\]/)[1];
  return new Set(list.split(',').map((name) => name.trim().split('::').pop()).filter(Boolean));
}

export async function startApp(evidenceDir) {
  await mkdir(evidenceDir, { recursive: true });
  const server = await createServer({
    root: ROOT,
    configFile: join(ROOT, 'vite.config.ts'),
    logLevel: 'error',
    server: { port: 0, strictPort: false, host: '127.0.0.1', hmr: false },
  });
  await server.listen();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  const engine = process.env.VERIFY_BROWSER ?? 'webkit';
  const browser =
    engine === 'chrome'
      ? await playwright.chromium.launch({ channel: 'chrome' })
      : await playwright[engine].launch();

  async function open(name, options = {}) {
    const context = await browser.newContext({ viewport: options.viewport ?? { width: 380, height: 560 }, colorScheme: options.colorScheme ?? 'light', userAgent: options.userAgent });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const problems = [];
    const requests = [];
    page.on('pageerror', (error) => problems.push(`uncaught: ${error.message}`));

    const openai = {
      validKeys: [API_KEY],
      hosts: ['api.openai.com'],
      transcript: { text: 'Giriş sayfasındaki hatayı bul' },
      answer: 'Find the bug on the login page',
      failWith: null,
      failTextWith: null,
      delayMs: 0,
    };
    await context.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
      const request = route.request();
      const target = new URL(request.url());
      const reply = (status, body) =>
        route.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      if (!openai.hosts.includes(target.hostname)) {
        problems.push(`unexpected request to ${target.host}`);
        return route.abort();
      }
      if (request.method() === 'OPTIONS') return reply(200, {});
      const body = request.postDataBuffer()?.toString('utf8') ?? '';
      requests.push({ host: target.hostname, path: target.pathname, body });
      const key = request.headers().authorization?.replace('Bearer ', '') ?? request.headers()['x-api-key'];
      if (openai.delayMs) await new Promise((resolve) => setTimeout(resolve, openai.delayMs));
      if (!openai.validKeys.includes(key)) return reply(401, { error: { message: 'Incorrect API key' } });
      if (openai.failWith) return reply(500, { error: { message: openai.failWith } });
      if (target.pathname.endsWith('/models')) return reply(200, { data: [] });
      if (target.pathname.endsWith('/v1/audio/transcriptions')) return reply(200, openai.transcript);
      if (openai.failTextWith) return reply(500, { error: { message: openai.failTextWith } });
      if (target.pathname === '/v1/messages') return reply(200, { content: [{ type: 'text', text: openai.answer }] });
      if (target.pathname.endsWith('/chat/completions')) {
        return reply(200, { choices: [{ message: { content: openai.answer } }] });
      }
      problems.push(`unexpected path ${target.pathname}`);
      return reply(404, {});
    });

    await page.addInitScript(installNativeSide, {
      apiKey: options.apiKey ?? null,
      settings: options.settings ?? null,
      accessibility: options.accessibility ?? true,
      engine: options.engine ?? { supported: true, installed: true, translation: 'installed' },
      window: options.window ?? 'main',
    });
    await page.goto(url, { timeout: 45_000 });

    let shots = 0;
    const calls = (command) =>
      page.evaluate((name) => window.__native.calls.filter((call) => call.command === name), command);
    return {
      open,
      page,
      openai,
      requests,
      calls,
      uploads: () => page.evaluate(() => window.__native.uploads),
      pressShortcut: (shortcut) => page.evaluate((s) => window.__native.pressShortcut(s), shortcut),
      emit: (event, payload) => page.evaluate(([e, p]) => window.__native.emit(e, p), [event, payload]),
      failPaste: (error) => page.evaluate((e) => { window.__native.pasteError = e; }, error),
      slowMicrophone: (ms) => page.evaluate((delay) => { window.__native.startDelayMs = delay; }, ms),
      leaveWindow: () => page.evaluate(() => { window.__native.focused = false; }),
      failMicrophone: (message) => page.evaluate((m) => { window.__native.micError = m; }, message),
      shot: (label) =>
        page.screenshot({ path: join(evidenceDir, `${name}-${String(++shots).padStart(2, '0')}-${label}.png`) }),
      async finish() {
        const native = await page.evaluate(() => ({ calls: window.__native.calls, unknown: window.__native.unknown }));
        const known = rustCommands();
        for (const command of native.unknown) problems.push(`unknown native command ${command}`);
        for (const { command } of native.calls) {
          if (!command.startsWith('plugin:') && !known.has(command)) {
            problems.push(`${command} is not registered in src-tauri/src/lib.rs`);
          }
        }
        const text = JSON.stringify({ native: native.calls, requests, problems }, null, 2);
        await writeFile(join(evidenceDir, `${name}.json`), text.replaceAll(API_KEY, '<key>'));
        await context.close();
        return problems;
      },
    };
  }

  return { engine, open, close: async () => { await browser.close(); await server.close(); } };
}
