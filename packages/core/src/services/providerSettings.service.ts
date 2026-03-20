/**
 * Provider Settings Service
 * Manages per-chat and global LLM provider settings
 */

import type { LatencyMode, LatencyConfig, LATENCY_CONFIGS } from '@pai/providers';
import { encrypt, decrypt, looksLikeApiKey, sanitizeForLogging } from '@pai/providers';

// Provider name type
export type ProviderName = 'groq' | 'openrouter' | 'openai' | 'anthropic' | 'ollama' | 'lmstudio';

// Provider settings for a chat
export interface ChatProviderSettings {
  chatId: string;
  provider: ProviderName;
  model: string;
  latencyMode: LatencyMode;
  fallbackProvider: ProviderName | null;
  updatedAt: Date;
}

// Global provider settings
export interface GlobalProviderSettings {
  defaultProvider: ProviderName;
  defaultModel: string;
  defaultLatencyMode: LatencyMode;
  defaultFallbackProvider: ProviderName | null;
}

// API key storage (encrypted)
export interface EncryptedApiKey {
  provider: ProviderName;
  encryptedKey: string;
  createdAt: Date;
  updatedAt: Date;
}

// In-memory storage for runtime (would be replaced with DB in production)
const globalSettings: GlobalProviderSettings = {
  defaultProvider: 'groq',
  defaultModel: 'llama-3.3-70b-versatile',
  defaultLatencyMode: 'balanced',
  defaultFallbackProvider: 'openrouter',
};

const chatSettings: Map<string, ChatProviderSettings> = new Map();
const apiKeys: Map<ProviderName, EncryptedApiKey> = new Map();

// Default models per provider
export const DEFAULT_MODELS: Record<ProviderName, string> = {
  groq: 'llama-3.3-70b-versatile',
  openrouter: 'anthropic/claude-sonnet-4-20250514',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-sonnet-4-20250514',
  ollama: 'llama3.3:latest',
  lmstudio: 'llama3.3:latest',
};

// Provider display names
export const PROVIDER_DISPLAY_NAMES: Record<ProviderName, string> = {
  groq: 'Groq (Free, Fast)',
  openrouter: 'OpenRouter (Multiple Models)',
  openai: 'OpenAI (GPT Models)',
  anthropic: 'Anthropic (Claude)',
  ollama: 'Ollama (Local)',
  lmstudio: 'LM Studio (Local)',
};

/**
 * Set an API key for a provider (encrypts and stores)
 */
export function setApiKey(provider: ProviderName, apiKey: string): void {
  if (!looksLikeApiKey(apiKey)) {
    throw new Error(`Invalid API key format for ${provider}`);
  }
  const encryptedKey = encrypt(apiKey);
  const now = new Date();
  apiKeys.set(provider, {
    provider,
    encryptedKey,
    createdAt: now,
    updatedAt: now,
  });
}

/**
 * Get the decrypted API key for a provider
 */
export function getApiKey(provider: ProviderName): string | null {
  const stored = apiKeys.get(provider);
  if (!stored) return null;
  return decrypt(stored.encryptedKey);
}

/**
 * Delete an API key for a provider
 */
export function deleteApiKey(provider: ProviderName): boolean {
  return apiKeys.delete(provider);
}

/**
 * Check if an API key exists for a provider
 */
export function hasApiKey(provider: ProviderName): boolean {
  return apiKeys.has(provider);
}

/**
 * List all providers with configured API keys
 */
export function listConfiguredProviders(): ProviderName[] {
  return Array.from(apiKeys.keys());
}

/**
 * Get global provider settings
 */
export function getGlobalSettings(): GlobalProviderSettings {
  return { ...globalSettings };
}

/**
 * Update global provider settings
 */
export function updateGlobalSettings(settings: Partial<GlobalProviderSettings>): GlobalProviderSettings {
  Object.assign(globalSettings, settings);
  return { ...globalSettings };
}

/**
 * Get provider settings for a specific chat
 */
export function getChatSettings(chatId: string): ChatProviderSettings | null {
  const settings = chatSettings.get(chatId);
  if (!settings) return null;
  return { ...settings };
}

/**
 * Get effective settings for a chat (falls back to global if no chat-specific settings)
 */
export function getEffectiveSettings(chatId: string | null): {
  provider: ProviderName;
  model: string;
  latencyMode: LatencyMode;
  fallbackProvider: ProviderName | null;
} {
  if (chatId) {
    const chat = chatSettings.get(chatId);
    if (chat) {
      return {
        provider: chat.provider,
        model: chat.model,
        latencyMode: chat.latencyMode,
        fallbackProvider: chat.fallbackProvider,
      };
    }
  }

  return {
    provider: globalSettings.defaultProvider,
    model: globalSettings.defaultModel,
    latencyMode: globalSettings.defaultLatencyMode,
    fallbackProvider: globalSettings.defaultFallbackProvider,
  };
}

/**
 * Update provider settings for a specific chat
 */
export function updateChatSettings(
  chatId: string,
  settings: Partial<Omit<ChatProviderSettings, 'chatId' | 'updatedAt'>>
): ChatProviderSettings {
  const existing = chatSettings.get(chatId);
  const now = new Date();

  const updated: ChatProviderSettings = {
    chatId,
    provider: settings.provider ?? existing?.provider ?? globalSettings.defaultProvider,
    model: settings.model ?? existing?.model ?? globalSettings.defaultModel,
    latencyMode: settings.latencyMode ?? existing?.latencyMode ?? globalSettings.defaultLatencyMode,
    fallbackProvider: settings.fallbackProvider !== undefined
      ? settings.fallbackProvider
      : existing?.fallbackProvider ?? globalSettings.defaultFallbackProvider,
    updatedAt: now,
  };

  chatSettings.set(chatId, updated);
  return { ...updated };
}

/**
 * Delete chat-specific settings (reverts to global)
 */
export function deleteChatSettings(chatId: string): boolean {
  return chatSettings.delete(chatId);
}

/**
 * List all chats with custom settings
 */
export function listChatSettings(): ChatProviderSettings[] {
  return Array.from(chatSettings.values()).map(s => ({ ...s }));
}

/**
 * Get latency configuration for a mode
 */
export function getLatencyConfig(mode: LatencyMode): LatencyConfig {
  const configs: Record<LatencyMode, LatencyConfig> = {
    ultra: {
      mode: 'ultra',
      timeoutMs: 10000,
      maxRetries: 2,
      preferFastest: true,
    },
    balanced: {
      mode: 'balanced',
      timeoutMs: 30000,
      maxRetries: 3,
      preferFastest: false,
    },
    quality: {
      mode: 'quality',
      timeoutMs: 120000,
      maxRetries: 3,
      preferFastest: false,
    },
  };
  return configs[mode];
}

/**
 * Get latency mode description
 */
export function getLatencyModeDescription(mode: LatencyMode): string {
  const descriptions: Record<LatencyMode, string> = {
    ultra: 'Fastest response, lower reasoning depth',
    balanced: 'Moderate speed and quality',
    quality: 'Higher reasoning depth, slower responses',
  };
  return descriptions[mode];
}

/**
 * Check if a provider is available (has API key configured)
 */
export function isProviderAvailable(provider: ProviderName): boolean {
  return apiKeys.has(provider);
}

/**
 * Get provider status for display (sanitized)
 */
export function getProviderStatus(provider: ProviderName): {
  configured: boolean;
  displayKey: string | null;
} {
  const hasKey = apiKeys.has(provider);
  if (!hasKey) {
    return { configured: false, displayKey: null };
  }

  // Return masked key for display
  const key = getApiKey(provider);
  if (!key) return { configured: false, displayKey: null };

  // Show first 4 and last 4 characters
  const masked = `${key.slice(0, 4)}...${key.slice(-4)}`;
  return { configured: true, displayKey: masked };
}

/**
 * Validate a model name for a provider
 */
export function isValidModel(provider: ProviderName, model: string): boolean {
  // Provider-specific model validation
  const validModels: Record<ProviderName, RegExp> = {
    groq: /^llama-3\.|^mixtral|^gemma2/,
    openrouter: /^anthropic\/|^openai\/|^google\/|^meta\//,
    openai: /^gpt-4o|^gpt-4-turbo|^gpt-3\.5/,
    anthropic: /^claude-/,
    ollama: /^.+$/, // Any model available in Ollama
    lmstudio: /^.+$/, // Any model available in LM Studio
  };

  return validModels[provider].test(model);
}

/**
 * Get available models for a provider (for selection)
 */
export function getAvailableModels(provider: ProviderName): string[] {
  const models: Record<ProviderName, string[]> = {
    groq: [
      'llama-3.3-70b-versatile',
      'llama-3.1-8b-instant',
      'mixtral-8x7b-32768',
    ],
    openrouter: [
      'anthropic/claude-sonnet-4-20250514',
      'openai/gpt-4o-mini',
      'google/gemini-pro-1.5',
      'meta-llama/llama-3-70b-instruct',
    ],
    openai: [
      'gpt-4o-mini',
      'gpt-4o',
      'gpt-4-turbo',
    ],
    anthropic: [
      'claude-sonnet-4-20250514',
      'claude-3-5-sonnet-20241022',
    ],
    ollama: [
      'llama3.3:latest',
      'llama3:latest',
      'mistral:latest',
    ],
    lmstudio: [
      'llama3.3:latest',
      'llama3:latest',
    ],
  };

  return models[provider] || [];
}
