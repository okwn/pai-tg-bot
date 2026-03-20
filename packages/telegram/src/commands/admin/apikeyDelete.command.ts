/**
 * API Key Delete Command
 * /apikey_delete <provider> - Delete the API key for a provider
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  deleteApiKey,
  hasApiKey,
  PROVIDER_DISPLAY_NAMES,
  type ProviderName,
} from '@pai/core/src/services/providerSettings.service.js';

export const apikeyDeleteCommandDefinition: CommandDefinition = {
  name: 'apikey_delete',
  description: 'Delete API key for a provider (DM only, admin only)',
  usage: '/apikey_delete <provider>',
  scope: 'dm',
  guard: 'admin',
  hidden: true, // Don't show in public help
};

const VALID_PROVIDERS: ProviderName[] = ['groq', 'openrouter', 'openai', 'anthropic', 'ollama', 'lmstudio'];

export async function handleApikeyDelete(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase();

  if (!args) {
    return {
      success: false,
      response: `Usage: /apikey_delete <provider>\n\nProviders: ${VALID_PROVIDERS.join(', ')}`,
    };
  }

  const provider = args as ProviderName;

  // Validate provider
  if (!VALID_PROVIDERS.includes(provider)) {
    return {
      success: false,
      response: `Invalid provider: *${provider}*\n\nValid providers: ${VALID_PROVIDERS.join(', ')}`,
    };
  }

  // Check if API key exists
  if (!hasApiKey(provider)) {
    return {
      success: false,
      response: `No API key configured for *${provider}*.`,
    };
  }

  // Delete the API key
  const deleted = deleteApiKey(provider);

  if (deleted) {
    return {
      success: true,
      response: `API key for *${provider}* has been deleted.`,
    };
  }

  return {
    success: false,
    response: 'Failed to delete API key. Please try again.',
  };
}

export const apikeyDeleteCommand: Command = {
  ...apikeyDeleteCommandDefinition,
  handler: handleApikeyDelete,
};
