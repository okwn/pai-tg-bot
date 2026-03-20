/**
 * Provider Set Command
 * /provider_set <provider> - Set the LLM provider for this chat
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  updateChatSettings,
  getEffectiveSettings,
  PROVIDER_DISPLAY_NAMES,
  isProviderAvailable,
  type ProviderName,
} from '@pai/core/src/services/providerSettings.service.js';

export const providerSetCommandDefinition: CommandDefinition = {
  name: 'provider_set',
  description: 'Set the LLM provider for this chat (DM only, admin only)',
  usage: '/provider_set <provider>\nProviders: groq, openrouter, openai, anthropic',
  scope: 'dm',
  guard: 'admin',
  aliases: ['provider_set', 'setprovider'],
};

const VALID_PROVIDERS: ProviderName[] = ['groq', 'openrouter', 'openai', 'anthropic', 'ollama', 'lmstudio'];

export async function handleProviderSet(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase();

  if (!args) {
    const current = getEffectiveSettings(String(context.chatId));
    const providerList = VALID_PROVIDERS.map(p => {
      const available = isProviderAvailable(p) ? '✓' : '✗';
      const name = PROVIDER_DISPLAY_NAMES[p];
      return `  ${available} ${p} - ${name}`;
    }).join('\n');

    return {
      success: false,
      response: `Current provider: *${current.provider}*\n\nAvailable providers:\n${providerList}\n\nUsage: /provider_set <provider>`,
    };
  }

  // Support "openrouter" format
  const provider = args as ProviderName;

  if (!VALID_PROVIDERS.includes(provider)) {
    return {
      success: false,
      response: `Invalid provider: *${args}*\n\nValid providers: ${VALID_PROVIDERS.join(', ')}`,
    };
  }

  // Check if API key is configured
  if (!isProviderAvailable(provider)) {
    return {
      success: false,
      response: `Provider *${provider}* is not configured.\n\nUse /apikey_set ${provider} <your_api_key> to add an API key.`,
    };
  }

  // Update settings
  const settings = updateChatSettings(String(context.chatId), { provider });

  return {
    success: true,
    response: `Provider set to *${settings.provider}*\n\nThis will be used for this chat. Use /provider_status to verify.`,
  };
}

export const providerSetCommand: Command = {
  ...providerSetCommandDefinition,
  handler: handleProviderSet,
};
