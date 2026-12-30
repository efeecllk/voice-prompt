import { load } from '@tauri-apps/plugin-store';
import { NO_KEYS, TEXT_PROVIDERS, type ApiKeys, type ProviderId } from './providers';

const STORE_NAME = 'settings.json';
const storeKey = (provider: ProviderId) => (provider === 'openai' ? 'apiKey' : `apiKey.${provider}`);

// Lazy-loaded store instance
let storeInstance: Awaited<ReturnType<typeof load>> | null = null;

async function getStore() {
  if (!storeInstance) {
    storeInstance = await load(STORE_NAME);
  }
  return storeInstance;
}

/**
 * Simple storage for settings using Tauri Store plugin
 * Stores data in app data directory as JSON file
 */
export const secureStorage = {
  async getApiKeys(): Promise<ApiKeys> {
    const keys = { ...NO_KEYS };
    try {
      const store = await getStore();
      for (const { id } of TEXT_PROVIDERS) keys[id] = (await store.get<string>(storeKey(id))) || '';
    } catch (error) {
      console.error('Failed to get API keys from store:', error);
    }
    return keys;
  },

  async setApiKey(provider: ProviderId, apiKey: string): Promise<boolean> {
    try {
      const store = await getStore();
      await store.set(storeKey(provider), apiKey);
      await store.save();
      return true;
    } catch (error) {
      console.error('Failed to save API key to store:', error);
      return false;
    }
  },
};
