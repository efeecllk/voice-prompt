import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { invoke } from '@tauri-apps/api/core';
import { secureStorage } from '../lib/secureStorage';
import { localeFor, NO_ENGINE, upgradeSettings, type EngineStatus } from '../lib/engine';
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

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'auto', name: 'Auto-detect', nativeName: 'Auto-detect' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'zh', name: 'Chinese', nativeName: '中文' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'nl', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski' },
  { code: 'sv', name: 'Swedish', nativeName: 'Svenska' },
  { code: 'da', name: 'Danish', nativeName: 'Dansk' },
  { code: 'no', name: 'Norwegian', nativeName: 'Norsk' },
  { code: 'fi', name: 'Finnish', nativeName: 'Suomi' },
  { code: 'el', name: 'Greek', nativeName: 'Ελληνικά' },
];

interface AppState {
  // Settings
  apiKeys: ApiKeys;
  apiKeysLoaded: boolean;
  speechProvider: ProviderId;
  textProvider: ProviderId;
  sourceLanguage: string;
  outputPrompt: string;
  shortcut: string;
  theme: 'light' | 'dark' | 'system';
  onboardingDone: boolean;

  // Dictation settings
  engine: 'local' | 'cloud';
  mode: 'dictate' | 'translate';
  typeAtCursor: boolean;
  pasteWhenDone: boolean; // instead of typing while speaking
  voiceCommands: boolean;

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
  liveText: string; // what is being said now

  // Actions
  loadApiKeys: () => Promise<void>;
  setApiKey: (provider: ProviderId, key: string) => Promise<void>;
  setSpeechProvider: (speechProvider: ProviderId) => void;
  setTextProvider: (textProvider: ProviderId) => void;
  setSourceLanguage: (language: string) => void;
  setOutputPrompt: (promptId: string) => void;
  setShortcut: (shortcut: string) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setOnboardingDone: (onboardingDone: boolean) => void;
  setEngine: (engine: 'local' | 'cloud') => void;
  setMode: (mode: 'dictate' | 'translate') => void;
  setTypeAtCursor: (typeAtCursor: boolean) => void;
  setPasteWhenDone: (pasteWhenDone: boolean) => void;
  setVoiceCommands: (voiceCommands: boolean) => void;
  refreshEngineStatus: () => Promise<void>;
  setLiveText: (liveText: string) => void;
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
      sourceLanguage: 'tr',
      outputPrompt: 'default-translation',
      shortcut: 'CommandOrControl+Shift+Space',
      theme: 'system',
      onboardingDone: false,

      // Dictation settings
      engine: 'local',
      mode: 'translate',
      typeAtCursor: true,
      pasteWhenDone: false,
      voiceCommands: true,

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
      liveText: '',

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
      setOutputPrompt: (outputPrompt) => set({ outputPrompt }),
      setShortcut: (shortcut) => set({ shortcut }),
      setTheme: (theme) => set({ theme }),
      setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
      setEngine: (engine) => set({ engine }),
      setMode: (mode) => set({ mode }),
      setTypeAtCursor: (typeAtCursor) => set({ typeAtCursor }),
      setPasteWhenDone: (pasteWhenDone) => set({ pasteWhenDone }),
      setVoiceCommands: (voiceCommands) => set({ voiceCommands }),
      refreshEngineStatus: async () => {
        const locale = localeFor(get().sourceLanguage);
        const engineStatus = await invoke<EngineStatus>('engine_status', { locale }).catch(
          () => NO_ENGINE
        );
        // The language may have changed while the check ran
        if (localeFor(get().sourceLanguage) === locale) set({ engineStatus });
      },
      setLiveText: (liveText) => set({ liveText }),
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
        set({ currentTurkish: '', currentEnglish: '', liveText: '', error: null }),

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
      merge: (saved, current) => ({ ...current, ...upgradeSettings(saved) }),
      partialize: (state) => ({
        // Note: apiKeys are stored separately via secureStorage (Tauri Store plugin)
        sourceLanguage: state.sourceLanguage,
        outputPrompt: state.outputPrompt,
        shortcut: state.shortcut,
        theme: state.theme,
        onboardingDone: state.onboardingDone,
        engine: state.engine,
        speechProvider: state.speechProvider,
        textProvider: state.textProvider,
        mode: state.mode,
        typeAtCursor: state.typeAtCursor,
        pasteWhenDone: state.pasteWhenDone,
        voiceCommands: state.voiceCommands,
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
