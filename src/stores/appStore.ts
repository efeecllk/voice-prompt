import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { invoke } from '@tauri-apps/api/core';
import { secureStorage } from '../lib/secureStorage';
import { DEVICE_ENGINE, deviceEngine, NO_ENGINE, recommendedEngine, upgradeSettings, type Engine, type EngineStatus } from '../lib/engine';
import { isMac } from '../lib/platform';
import { localeFor, matchLanguage, SPOKEN_LANGUAGES } from '../lib/languages';
import { phraseKey, type PhraseEdits } from '../lib/voiceCommands';
import { applyAppLanguage } from '../lib/appLanguage';
import { SYSTEM } from '../i18n';
import { AS_SPOKEN } from '../i18n/voice';
import { NO_KEYS, type ApiKeys, type ProviderId } from '../lib/providers';

export interface HistoryItem {
  id: string;
  turkishText: string;
  englishText: string;
  timestamp: number;
  isFavorite?: boolean;
}

export interface CustomPrompt {
  id: string;
  name: string;
  description: string;
  systemPrompt: string;
  createdAt: number;
  updatedAt: number;
}

export interface CustomOutputFormat {
  id: string;
  name: string;
  description: string;
  icon: string;
  systemPrompt: string;
  outputFormat: 'text' | 'code-block';
  codeBlockLang?: string;
  createdAt: number;
  updatedAt: number;
}

interface AppState {
  // Settings
  apiKeys: ApiKeys;
  apiKeysLoaded: boolean;
  speechProvider: ProviderId;
  textProvider: ProviderId;
  sourceLanguage: string;
  appLanguage: string;
  outputPrompt: string;
  shortcut: string;
  theme: 'light' | 'dark' | 'system';
  onboardingDone: boolean;

  // Dictation settings
  engine: Engine;
  enginePicked: boolean;
  settingUp: boolean;
  mode: 'dictate' | 'translate';
  typeAtCursor: boolean;
  pasteWhenDone: boolean; // instead of typing while speaking
  voiceCommands: boolean;
  phraseLanguage: string;
  phraseEdits: PhraseEdits;
  myWords: string[];

  // Terminal settings
  targetTerminal: string;
  autoPaste: boolean;
  autoSubmit: boolean;

  // History
  history: HistoryItem[];

  // Custom Prompts
  customPrompts: CustomPrompt[];

  // Custom Output Formats (for Output Format dropdown)
  customOutputFormats: CustomOutputFormat[];

  // Current state
  isRecording: boolean;
  isProcessing: boolean;
  currentTurkish: string;
  currentEnglish: string;
  error: string | null;
  engineStatus: EngineStatus | null;
  appleSupported: boolean;
  failedRecording: Blob | null;

  // Actions
  loadApiKeys: () => Promise<void>;
  setApiKey: (provider: ProviderId, key: string) => Promise<void>;
  setSpeechProvider: (speechProvider: ProviderId) => void;
  setTextProvider: (textProvider: ProviderId) => void;
  setSourceLanguage: (language: string) => void;
  setAppLanguage: (language: string) => void;
  setOutputPrompt: (promptId: string) => void;
  setShortcut: (shortcut: string) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  startSetup: () => void;
  setOnboardingDone: (onboardingDone: boolean) => void;
  setEngine: (engine: Engine) => void;
  setMode: (mode: 'dictate' | 'translate') => void;
  setTypeAtCursor: (typeAtCursor: boolean) => void;
  setPasteWhenDone: (pasteWhenDone: boolean) => void;
  setVoiceCommands: (voiceCommands: boolean) => void;
  setPhraseLanguage: (phraseLanguage: string) => void;
  addPhrase: (command: string, phrase: string) => void;
  removePhrase: (command: string, phrase: string) => void;
  resetPhrases: (command: string) => void;
  addWord: (word: string) => void;
  removeWord: (word: string) => void;
  refreshEngineStatus: () => Promise<void>;
  setFailedRecording: (failedRecording: Blob) => void;
  setTargetTerminal: (terminal: string) => void;
  setAutoPaste: (autoPaste: boolean) => void;
  setAutoSubmit: (autoSubmit: boolean) => void;
  setRecording: (isRecording: boolean) => void;
  setProcessing: (isProcessing: boolean) => void;
  setResult: (turkish: string, english: string) => void;
  setError: (error: string | null) => void;
  addToHistory: (turkish: string, english: string) => void;
  clearHistory: () => void;
  clearCurrent: () => void;
  toggleFavorite: (id: string) => void;
  addCustomPrompt: (prompt: Omit<CustomPrompt, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateCustomPrompt: (id: string, updates: Partial<Omit<CustomPrompt, 'id' | 'createdAt'>>) => void;
  deleteCustomPrompt: (id: string) => void;
  addCustomOutputFormat: (format: Omit<CustomOutputFormat, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateCustomOutputFormat: (id: string, updates: Partial<Omit<CustomOutputFormat, 'id' | 'createdAt'>>) => void;
  deleteCustomOutputFormat: (id: string) => void;
}

const HISTORY_LIMIT = 20;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      // Settings
      apiKeys: NO_KEYS,
      apiKeysLoaded: false,
      speechProvider: 'openai',
      textProvider: 'openai',
      sourceLanguage: matchLanguage(navigator.language, SPOKEN_LANGUAGES),
      appLanguage: SYSTEM,
      outputPrompt: 'default-translation',
      shortcut: 'CommandOrControl+Shift+Space',
      theme: 'system',
      onboardingDone: false,

      // Dictation settings
      engine: DEVICE_ENGINE,
      enginePicked: false,
      settingUp: false,
      mode: isMac ? 'translate' : 'dictate',
      typeAtCursor: true,
      pasteWhenDone: false,
      voiceCommands: true,
      phraseLanguage: AS_SPOKEN,
      phraseEdits: {},
      myWords: [],

      // Terminal settings
      targetTerminal: '',
      autoPaste: false,
      autoSubmit: false,

      // History
      history: [],

      // Custom Prompts
      customPrompts: [],

      // Custom Output Formats
      customOutputFormats: [],

      // Current state
      isRecording: false,
      isProcessing: false,
      currentTurkish: '',
      currentEnglish: '',
      error: null,
      engineStatus: null,
      appleSupported: isMac,
      failedRecording: null,

      // Actions
      loadApiKeys: async () => {
        set({ apiKeys: await secureStorage.getApiKeys(), apiKeysLoaded: true });
      },
      setApiKey: async (provider, apiKey) => {
        if (await secureStorage.setApiKey(provider, apiKey)) {
          set({ apiKeys: { ...get().apiKeys, [provider]: apiKey } });
        }
      },
      setSpeechProvider: (speechProvider) => set({ speechProvider }),
      setTextProvider: (textProvider) => set({ textProvider }),
      setSourceLanguage: (sourceLanguage) => {
        // The status belongs to one language, so the old one no longer applies
        set({ sourceLanguage, engineStatus: null });
        void get().refreshEngineStatus();
      },
      setAppLanguage: (appLanguage) => {
        set({ appLanguage });
        void applyAppLanguage(appLanguage);
      },
      setOutputPrompt: (outputPrompt) => set({ outputPrompt }),
      setShortcut: (shortcut) => set({ shortcut }),
      setTheme: (theme) => set({ theme }),
      startSetup: () => {
        set({ settingUp: true });
        void get().refreshEngineStatus();
      },
      setOnboardingDone: (onboardingDone) => set({ onboardingDone, settingUp: false }),
      setEngine: (engine) => {
        set({ engine, enginePicked: true, engineStatus: null });
        void get().refreshEngineStatus();
      },
      setMode: (mode) => set({ mode }),
      setTypeAtCursor: (typeAtCursor) => set({ typeAtCursor }),
      setPasteWhenDone: (pasteWhenDone) => set({ pasteWhenDone }),
      setVoiceCommands: (voiceCommands) => set({ voiceCommands }),
      setPhraseLanguage: (phraseLanguage) => set({ phraseLanguage }),
      addPhrase: (command, phrase) => {
        const { phraseEdits } = get();
        const { added = [], removed = [] } = phraseEdits[command] ?? {};
        const key = phraseKey(phrase);
        const edit = { added: [...added, phrase], removed: removed.filter((other) => other !== key) };
        set({ phraseEdits: { ...phraseEdits, [command]: edit } });
      },
      removePhrase: (command, phrase) => {
        const { phraseEdits } = get();
        const { added = [], removed = [] } = phraseEdits[command] ?? {};
        const key = phraseKey(phrase);
        const edit = { added: added.filter((other) => phraseKey(other) !== key), removed: [...removed, key] };
        set({ phraseEdits: { ...phraseEdits, [command]: edit } });
      },
      resetPhrases: (command) => {
        const { [command]: _, ...phraseEdits } = get().phraseEdits;
        set({ phraseEdits });
      },
      addWord: (text) => {
        const word = text.trim().replace(/\s+/g, ' ');
        if (!word) return;
        const others = get().myWords.filter((other) => other.toLowerCase() !== word.toLowerCase());
        set({ myWords: [word, ...others] });
      },
      removeWord: (word) => set({ myWords: get().myWords.filter((other) => other !== word) }),
      refreshEngineStatus: async () => {
        const wanted = () => ({ engine: deviceEngine(get().engine), locale: localeFor(get().sourceLanguage) });
        const { engine, locale } = wanted();
        const check = (engine: Engine) => invoke<EngineStatus>('engine_status', { engine, locale }).catch(() => NO_ENGINE);
        const apple = isMac ? check('local') : NO_ENGINE;
        const [{ supported: appleSupported }, engineStatus] = await Promise.all([apple, engine === 'local' ? apple : check(engine)]);
        // The language or the engine may have changed while the check ran
        if (wanted().locale !== locale || wanted().engine !== engine) return;
        const { engine: current, enginePicked, settingUp } = get();
        const recommended = recommendedEngine(appleSupported);
        if (settingUp && !enginePicked && current !== 'cloud' && current !== recommended) {
          set({ engine: recommended, appleSupported });
          return get().refreshEngineStatus();
        }
        set({ engineStatus, appleSupported });
      },
      setFailedRecording: (failedRecording) => set({ failedRecording }),
      setTargetTerminal: (targetTerminal) => set({ targetTerminal }),
      setAutoPaste: (autoPaste) => set({ autoPaste }),
      setAutoSubmit: (autoSubmit) => set({ autoSubmit }),
      setRecording: (isRecording) => set({ isRecording }),
      setProcessing: (isProcessing) => set({ isProcessing }),
      setResult: (currentTurkish, currentEnglish) =>
        set({ currentTurkish, currentEnglish, error: null }),
      setError: (error) => set({ error, isProcessing: false }),

      addToHistory: (turkishText, englishText) => {
        const newItem: HistoryItem = {
          id: crypto.randomUUID(),
          turkishText,
          englishText,
          timestamp: Date.now(),
        };

        const items = [newItem, ...get().history];
        const recent = new Set(items.filter((item) => !item.isFavorite).slice(0, HISTORY_LIMIT));
        set({ history: items.filter((item) => item.isFavorite || recent.has(item)) });
      },

      clearHistory: () => set({ history: [] }),

      clearCurrent: () =>
        set({ currentTurkish: '', currentEnglish: '', error: null, failedRecording: null }),

      toggleFavorite: (id) => {
        const history = get().history;
        const newHistory = history.map((item) =>
          item.id === id ? { ...item, isFavorite: !item.isFavorite } : item
        );
        set({ history: newHistory });
      },

      addCustomPrompt: (prompt) => {
        const newPrompt: CustomPrompt = {
          ...prompt,
          id: `custom-${crypto.randomUUID()}`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const customPrompts = get().customPrompts;
        set({ customPrompts: [newPrompt, ...customPrompts] });
      },

      updateCustomPrompt: (id, updates) => {
        const customPrompts = get().customPrompts;
        const newPrompts = customPrompts.map((p) =>
          p.id === id ? { ...p, ...updates, updatedAt: Date.now() } : p
        );
        set({ customPrompts: newPrompts });
      },

      deleteCustomPrompt: (id) => {
        const customPrompts = get().customPrompts;
        set({ customPrompts: customPrompts.filter((p) => p.id !== id) });
      },

      addCustomOutputFormat: (format) => {
        const newFormat: CustomOutputFormat = {
          ...format,
          id: `output-${crypto.randomUUID()}`,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        const customOutputFormats = get().customOutputFormats;
        set({ customOutputFormats: [newFormat, ...customOutputFormats] });
      },

      updateCustomOutputFormat: (id, updates) => {
        const customOutputFormats = get().customOutputFormats;
        const newFormats = customOutputFormats.map((f) =>
          f.id === id ? { ...f, ...updates, updatedAt: Date.now() } : f
        );
        set({ customOutputFormats: newFormats });
      },

      deleteCustomOutputFormat: (id) => {
        const customOutputFormats = get().customOutputFormats;
        set({ customOutputFormats: customOutputFormats.filter((f) => f.id !== id) });
      },
    }),
    {
      name: 'voice-prompt-storage',
      merge: (saved, current) => ({ ...current, ...upgradeSettings(saved, isMac) }),
      partialize: (state) => ({
        // Note: apiKeys are stored separately via secureStorage (Tauri Store plugin)
        sourceLanguage: state.sourceLanguage,
        appLanguage: state.appLanguage,
        outputPrompt: state.outputPrompt,
        shortcut: state.shortcut,
        theme: state.theme,
        onboardingDone: state.onboardingDone,
        engine: state.engine,
        enginePicked: state.enginePicked,
        speechProvider: state.speechProvider,
        textProvider: state.textProvider,
        mode: state.mode,
        typeAtCursor: state.typeAtCursor,
        pasteWhenDone: state.pasteWhenDone,
        voiceCommands: state.voiceCommands,
        phraseLanguage: state.phraseLanguage,
        phraseEdits: state.phraseEdits,
        myWords: state.myWords,
        targetTerminal: state.targetTerminal,
        autoPaste: state.autoPaste,
        autoSubmit: state.autoSubmit,
        history: state.history,
        customPrompts: state.customPrompts,
        customOutputFormats: state.customOutputFormats,
      }),
    }
  )
);
