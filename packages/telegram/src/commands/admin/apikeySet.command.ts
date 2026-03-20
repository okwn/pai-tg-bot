/**
 * API Key Set Command
 * /apikey_set <provider> <key> - Set the API key for a provider
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  setApiKey,
  hasApiKey,
  PROVIDER_DISPLAY_NAMES,
  type ProviderName,
} from '@pai/core/src/services/providerSettings.service.js';
import { looksLikeApiKey, setEncryptedApiKey } from '@pai/providers';
import { encrypt } from '@pai/providers';

export const apikeySetCommandDefinition: CommandDefinition = {
  name: 'apikey_set',
  description: 'Set API key for a provider (DM only, admin only)',
  usage: '/apikey_set <provider> <key>\nExample: /apikey_set groq sk-...',
  scope: 'dm',
  guard: 'admin',
  hidden: true, // Don't show in public help
};

const VALID_PROVIDERS: ProviderName[] = ['groq', 'openrouter', 'openai', 'anthropic', 'ollama', 'lmstudio'];

export async function handleApikeySet(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim();

  if (!args) {
    return {
      success: false,
      response: `Usage: /apikey_set <provider> <key>\n\nProviders: ${VALID_PROVIDERS.join(', ')}`,
    };
  }

  // Parse provider and key
  const parts = args.split(/\s+/);
  if (parts.length < 2) {
    return {
      success: false,
      response: 'Usage: /apikey_set <provider> <key>\n\nExample: /apikey_set groq sk-...',
    };
  }

  const provider = parts[0].toLowerCase() as ProviderName;
  const apiKey = parts.slice(1).join(' ');

  // Validate provider
  if (!VALID_PROVIDERS.includes(provider)) {
    return {
      success: false,
      response: `Invalid provider: *${provider}*\n\nValid providers: ${VALID_PROVIDERS.join(', ')}`,
    };
  }

  // Validate API key format (basic check)
  if (!looksLikeApiKey(apiKey) && !apiKey.startsWith('sk-') && !apiKey.startsWith('gsk_') && !apiKey.startsWith('oc')) {
    // For local providers like ollama/lmstudio, accept any non-empty key
    if (provider !== 'ollama' && provider !== 'lmstudio') {
      return {
        success: false,
        response: 'The API key format looks suspicious. Please verify you have the correct key.',
      };
    }
  }

  try {
    // Encrypt and store the API key
    setApiKey(provider, apiKey);

    // Also store encrypted key in router for provider instances
    const encryptedKey = encrypt(apiKey);
    setEncryptedApiKey(provider, encryptedKey);

    // Get masked version for display
    const maskedKey = apiKey.slice(0, 4) + '...' + apiKey.slice(-4);

    return {
      success: true,
      response: `API key for *${provider}* has been saved.\n\nKey: \`${maskedKey}\`\n\nYour key is encrypted and stored securely.`,
    };
  } catch (error) {
    return {
      success: false,
      response: 'Failed to save API key. Please try again.',
    };
  }
}

export const apikeySetCommand: Command = {
  ...apikeySetCommandDefinition,
  handler: handleApikeySet,
};
