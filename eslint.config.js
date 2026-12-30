import tseslint from 'typescript-eslint';

const EFFECTS = new Set(['useEffect', 'useLayoutEffect', 'useInsertionEffect']);

const noEffect = {
  create: (context) => ({
    CallExpression(node) {
      const name = node.callee.property?.name ?? node.callee.name;
      if (EFFECTS.has(name)) {
        context.report({
          node,
          message: `${name} is banned. Do the work in the event handler or the store action that causes it, derive the value while rendering, or subscribe with useSyncExternalStore.`,
        });
      }
    },
  }),
};

const noComments = {
  create: (context) => ({
    Program() {
      for (const comment of context.sourceCode.getAllComments()) {
        if (/^\s*(@ts-expect-error|\/ <reference)/.test(comment.value)) continue;
        context.report({
          loc: comment.loc,
          message: 'Comments are banned in src/. Say it with a name or a test; put the reason for a change in the commit message.',
        });
      }
    },
  }),
};

const oneNetworkDoor = {
  create: (context) => ({
    CallExpression(node) {
      const name = node.callee.property?.name ?? node.callee.name;
      if (name === 'fetch') {
        context.report({ node, message: 'Network calls live in src/lib/openai.ts, where the API key is handled.' });
      }
    },
  }),
};

const KEY_STORE = {
  group: ['@tauri-apps/plugin-store'],
  message: 'The API key store is reached through src/lib/secureStorage.ts only.',
};
const UPWARD = {
  regex: '(^|/)(components|hooks|App)(/|$)',
  message: 'src/lib, src/stores and src/prompts sit below the UI and cannot import from it.',
};
const STORE_FROM_LIB = {
  regex: '(^|/)stores(/|$)',
  message: 'src/lib is below the store. Pass the value in as an argument.',
};
const limit = (...patterns) => ({ 'no-restricted-imports': ['error', { patterns }] });

export default [
  { ignores: ['dist', 'src-tauri', '.claude', '.verify'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    linterOptions: { noInlineConfig: true },
    plugins: { app: { rules: { 'no-effect': noEffect, 'no-comments': noComments, 'one-network-door': oneNetworkDoor } } },
    rules: {
      'app/no-effect': 'error',
      'app/no-comments': 'error',
      'app/one-network-door': 'error',
      ...limit(KEY_STORE),
    },
  },
  { files: ['src/stores/**', 'src/prompts/**'], rules: limit(KEY_STORE, UPWARD) },
  { files: ['src/lib/**'], rules: limit(KEY_STORE, UPWARD, STORE_FROM_LIB) },
  { files: ['src/lib/secureStorage.ts'], rules: limit(UPWARD, STORE_FROM_LIB) },
  { files: ['src/lib/openai.ts'], rules: { 'app/one-network-door': 'off' } },
];
