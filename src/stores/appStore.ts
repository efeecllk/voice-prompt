import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { secureStorage } from '../lib/secureStorage';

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
  apiKey: string;
  apiKeyLoaded: boolean;
  sourceLanguage: string;
  outputPrompt: string;
  shortcut: string;
  theme: 'light' | 'dark' | 'system';
  onboardingDone: boolean;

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

  // Actions
  loadApiKey: () => Promise<void>;
  setApiKey: (key: string) => Promise<void>;
  setSourceLanguage: (language: string) => void;
  setOutputPrompt: (promptId: string) => void;
  setShortcut: (shortcut: string) => void;
  setTheme: (theme: 'light' | 'dark' | 'system') => void;
  setOnboardingDone: (onboardingDone: boolean) => void;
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
      apiKey: '',
      apiKeyLoaded: false,
      sourceLanguage: 'tr',
      outputPrompt: 'default-translation',
      shortcut: 'CommandOrControl+Shift+Space',
      theme: 'system',
      onboardingDone: false,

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

      // Actions
      loadApiKey: async () => {
        const apiKey = await secureStorage.getApiKey();
        set({ apiKey, apiKeyLoaded: true });
      },
      setApiKey: async (apiKey) => {
        const success = await secureStorage.setApiKey(apiKey);
        if (success) {
          set({ apiKey });
        }
      },
      setSourceLanguage: (sourceLanguage) => set({ sourceLanguage }),
      setOutputPrompt: (outputPrompt) => set({ outputPrompt }),
      setShortcut: (shortcut) => set({ shortcut }),
      setTheme: (theme) => set({ theme }),
      setOnboardingDone: (onboardingDone) => set({ onboardingDone }),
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
        set({ currentTurkish: '', currentEnglish: '', error: null }),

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
      partialize: (state) => ({
        // Note: apiKey is stored separately via secureStorage (Tauri Store plugin)
        sourceLanguage: state.sourceLanguage,
        outputPrompt: state.outputPrompt,
        shortcut: state.shortcut,
        theme: state.theme,
        onboardingDone: state.onboardingDone,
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
