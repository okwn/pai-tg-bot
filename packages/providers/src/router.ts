/**
 * Provider Router
 * Handles routing requests to the appropriate LLM provider with fallback support
 */

import type {
  LLMMessage,
  LLMResponse,
  ChatOptions,
  LatencyMode,
  LatencyConfig,
  ProviderStatus,
  ModelInfo,
} from './interfaces.js';
import { getModelsByLatency } from './interfaces.js';
import {
  getEffectiveSettings,
  getLatencyConfig,
  isProviderAvailable,
  type ProviderName,
} from '@pai/core/src/services/providerSettings.service.js';
import { GroqProvider } from './groq.provider.js';
import { OpenRouterProvider } from './openrouter.provider.js';
import { OpenAICompatibleProvider } from './openai-compatible.provider.js';
import { withRetryAndTimeout } from './utils.js';
import { ProviderExhaustedError, sanitizeForLogging } from './utils.js';
import { DEFAULT_RETRY_POLICY } from './interfaces.js';

// Provider instances (lazily initialized)
const providers: Map<ProviderName, GroqProvider | OpenRouterProvider | OpenAICompatibleProvider> = new Map();

/**
 * Get or create a provider instance
 */
function getProvider(name: ProviderName, encryptedApiKey: string): GroqProvider | OpenRouterProvider | OpenAICompatibleProvider {
  let provider = providers.get(name);

  if (!provider) {
    switch (name) {
      case 'groq':
        provider = new GroqProvider(encryptedApiKey);
        break;
      case 'openrouter':
        provider = new OpenRouterProvider(encryptedApiKey);
        break;
      case 'openai':
      case 'anthropic':
        // OpenAI and Anthropic use OpenAI-compatible format
        provider = new OpenAICompatibleProvider({
          name,
          baseUrl: name === 'anthropic'
            ? 'https://api.anthropic.com/v1'
            : 'https://api.openai.com/v1',
          defaultModel: name === 'anthropic' ? 'claude-sonnet-4-20250514' : 'gpt-4o-mini',
          encryptedApiKey,
        });
        break;
      case 'ollama':
        provider = new OpenAICompatibleProvider({
          name,
          baseUrl: process.env.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
          defaultModel: 'llama3.3:latest',
          encryptedApiKey,
        });
        break;
      case 'lmstudio':
        provider = new OpenAICompatibleProvider({
          name,
          baseUrl: process.env.LMSTUDIO_BASE_URL || 'http://localhost:1234/v1',
          defaultModel: 'llama3.3:latest',
          encryptedApiKey,
        });
        break;
      default:
        throw new Error(`Unknown provider: ${name}`);
    }
    providers.set(name, provider);
  }

  return provider;
}

/**
 * Get API key for a provider (from settings service)
 */
async function getProviderApiKey(provider: ProviderName): Promise<string | null> {
  // Dynamic import to avoid circular dependency
  const { getApiKey } = await import('@pai/core/src/services/providerSettings.service.js');
  return getApiKey(provider);
}

// Encrypted API keys cache
const encryptedKeys: Map<ProviderName, string> = new Map();

/**
 * Set encrypted API key for a provider (called during initialization)
 */
export function setEncryptedApiKey(provider: ProviderName, encryptedKey: string): void {
  encryptedKeys.set(provider, encryptedKey);
  // Clear provider instance so it gets recreated with new key
  providers.delete(provider);
}

/**
 * Get the best model for a provider based on latency mode
 */
function getBestModelForProvider(
  provider: ProviderName,
  latencyMode: LatencyMode,
  preferredModel?: string
): string {
  // If a preferred model is specified and is valid for this provider, use it
  if (preferredModel) {
    return preferredModel;
  }

  // Get models sorted by latency
  const modelsByLatency = getModelsByLatency(provider);

  if (modelsByLatency.length === 0) {
    // Fall back to default models
    const defaults: Record<ProviderName, string> = {
      groq: 'llama-3.3-70b-versatile',
      openrouter: 'anthropic/claude-sonnet-4-20250514',
      openai: 'gpt-4o-mini',
      anthropic: 'claude-sonnet-4-20250514',
      ollama: 'llama3.3:latest',
      lmstudio: 'llama3.3:latest',
    };
    return defaults[provider];
  }

  // For ultra mode, always pick the fastest
  if (latencyMode === 'ultra') {
    return modelsByLatency[0].name;
  }

  // For quality mode, pick a more capable model (not necessarily the fastest)
  if (latencyMode === 'quality') {
    // Pick a model that's more capable (higher in the list for reasoning tasks)
    const capable = modelsByLatency.find(m =>
      m.name.includes('claude') || m.name.includes('gpt-4') || m.name.includes('llama-3.3')
    );
    return capable?.name || modelsByLatency[0].name;
  }

  // For balanced, pick the middle ground
  return modelsByLatency[Math.floor(modelsByLatency.length / 2)]?.name || modelsByLatency[0].name;
}

/**
 * Send a chat message with automatic provider routing and fallback
 */
export async function chatWithRouter(
  messages: LLMMessage[],
  chatId: string | null,
  options: ChatOptions = {}
): Promise<LLMResponse> {
  const settings = getEffectiveSettings(chatId);
  const latencyConfig = getLatencyConfig(settings.latencyMode);

  const primaryProvider = settings.provider;
  const fallbackProvider = settings.fallbackProvider;

  // Try primary provider first
  const primaryResult = await tryProvider(
    primaryProvider,
    messages,
    settings.model || getBestModelForProvider(primaryProvider, settings.latencyMode),
    latencyConfig,
    options
  );

  if (primaryResult.success) {
    return primaryResult.response;
  }

  // If primary failed and we have a fallback, try it
  if (fallbackProvider && primaryResult.error) {
    const fallbackResult = await tryProvider(
      fallbackProvider,
      messages,
      getBestModelForProvider(fallbackProvider, settings.latencyMode),
      latencyConfig,
      options
    );

    if (fallbackResult.success) {
      return fallbackResult.response;
    }

    // Both failed, throw error with details about primary failure
    throw new ProviderExhaustedError(
      `All providers failed. Primary (${primaryProvider}): ${sanitizeForLogging(primaryResult.error.message)}. ` +
      `Fallback (${fallbackProvider}): ${sanitizeForLogging(fallbackResult.error.message)}`,
      primaryProvider,
      2,
      primaryResult.error
    );
  }

  // No fallback, throw primary error
  throw primaryResult.error;
}

interface TryProviderResult {
  success: boolean;
  response?: LLMResponse;
  error?: Error;
}

/**
 * Try to send a chat message to a specific provider
 */
async function tryProvider(
  provider: ProviderName,
  messages: LLMMessage[],
  model: string,
  latencyConfig: LatencyConfig,
  options: ChatOptions
): Promise<TryProviderResult> {
  const encryptedKey = encryptedKeys.get(provider);

  if (!encryptedKey) {
    return {
      success: false,
      error: new Error(`Provider ${provider} not configured`),
    };
  }

  try {
    const providerInstance = getProvider(provider, encryptedKey);
    const response = await withRetryAndTimeout(
      () => providerInstance.chat(messages, { ...options, model }),
      DEFAULT_RETRY_POLICY,
      latencyConfig.timeoutMs,
      provider,
      `${provider}.chat`
    );
    return { success: true, response };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}

/**
 * Check the health status of all configured providers
 */
export async function getAllProviderStatuses(): Promise<ProviderStatus[]> {
  const statuses: ProviderStatus[] = [];
  const configuredProviders: ProviderName[] = [];

  // Get all configured providers from encrypted keys
  for (const [provider] of encryptedKeys) {
    configuredProviders.push(provider);
  }

  for (const provider of configuredProviders) {
    const encryptedKey = encryptedKeys.get(provider);
    if (!encryptedKey) continue;

    try {
      const providerInstance = getProvider(provider, encryptedKey);
      const health = await providerInstance.healthCheck();
      statuses.push({
        provider,
        available: health.available,
        latencyMs: health.latencyMs,
        error: health.error,
        lastChecked: new Date(),
      });
    } catch (error) {
      statuses.push({
        provider,
        available: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        lastChecked: new Date(),
      });
    }
  }

  return statuses;
}

/**
 * Get the current routing configuration for display
 */
export function getRouterInfo(chatId: string | null): {
  effectiveProvider: ProviderName;
  effectiveModel: string;
  latencyMode: LatencyMode;
  fallbackProvider: ProviderName | null;
  hasPrimaryKey: boolean;
  hasFallbackKey: boolean;
} {
  const settings = getEffectiveSettings(chatId);

  return {
    effectiveProvider: settings.provider,
    effectiveModel: settings.model,
    latencyMode: settings.latencyMode,
    fallbackProvider: settings.fallbackProvider,
    hasPrimaryKey: isProviderAvailable(settings.provider),
    hasFallbackKey: settings.fallbackProvider
      ? isProviderAvailable(settings.fallbackProvider)
      : false,
  };
}
