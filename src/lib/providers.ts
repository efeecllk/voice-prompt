export type ProviderId = 'openai' | 'groq' | 'gemini' | 'anthropic';

export type ApiKeys = Record<ProviderId, string>;

export interface Provider {
  id: ProviderId;
  name: string;
  baseUrl: string;
  keyUrl: string;
  keyHint: string;
  textModel: string;
  textOptions?: Record<string, string>;
  speech?: { model: string; languageField: string; price: string };
}

export const PROVIDERS: Record<ProviderId, Provider> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyHint: 'sk-...',
    textModel: 'gpt-6-luna',
    textOptions: { reasoning_effort: 'none' },
    speech: { model: 'gpt-transcribe', languageField: 'languages[]', price: 'About $0.27 per hour of speech' },
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    keyUrl: 'https://console.groq.com/keys',
    keyHint: 'gsk_...',
    textModel: 'openai/gpt-oss-20b',
    textOptions: { reasoning_effort: 'low' },
    speech: { model: 'whisper-large-v3-turbo', languageField: 'language', price: 'About $0.04 per hour of speech' },
  },
  gemini: {
    id: 'gemini',
    name: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'Paste your key',
    textModel: 'gemini-3.5-flash-lite',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Claude',
    baseUrl: 'https://api.anthropic.com/v1',
    keyUrl: 'https://platform.claude.com/keys/api-keys',
    keyHint: 'sk-ant-...',
    textModel: 'claude-haiku-5-5',
  },
};

export const TEXT_PROVIDERS = Object.values(PROVIDERS);
export const SPEECH_PROVIDERS = TEXT_PROVIDERS.filter((provider) => provider.speech);

export const NO_KEYS: ApiKeys = { openai: '', groq: '', gemini: '', anthropic: '' };
