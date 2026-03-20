/**
 * Provider Status Command
 * /provider_status - Show current provider configuration and status
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  getEffectiveSettings,
  getGlobalSettings,
  getProviderStatus,
  getLatencyModeDescription,
  PROVIDER_DISPLAY_NAMES,
  listConfiguredProviders,
  type ProviderName,
} from '@pai/core/src/services/providerSettings.service.js';
import { getRouterInfo, getAllProviderStatuses } from '@pai/providers';
import { sanitizeForLogging } from '@pai/providers';

export const providerStatusCommandDefinition: CommandDefinition = {
  name: 'provider_status',
  description: 'Show current LLM provider status (DM only, admin only)',
  usage: '/provider_status',
  scope: 'dm',
  guard: 'admin',
  aliases: ['providerstatus', 'provider_status'],
};

export async function handleProviderStatus(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const chatIdStr = String(context.chatId);

  // Get effective settings for this chat
  const settings = getEffectiveSettings(chatIdStr);
  const global = getGlobalSettings();
  const routerInfo = getRouterInfo(chatIdStr);

  // Build response
  let response = '*Provider Status*\n\n';

  // Current configuration
  response += '*Current Configuration:*\n';
  response += `  Provider: *${settings.provider}*\n`;
  response += `  Model: *${settings.model}*\n`;
  response += `  Latency Mode: *${settings.latencyMode}* - ${getLatencyModeDescription(settings.latencyMode)}\n`;

  if (settings.fallbackProvider) {
    response += `  Fallback: *${settings.fallbackProvider}*\n`;
  } else {
    response += `  Fallback: *none*\n`;
  }
  response += '\n';

  // Provider keys status (show masked)
  const configuredProviders = listConfiguredProviders();
  if (configuredProviders.length > 0) {
    response += '*Configured API Keys:*\n';
    for (const p of configuredProviders) {
      const status = getProviderStatus(p);
      if (status.configured && status.displayKey) {
        response += `  ✓ *${p}*: \`${status.displayKey}\`\n`;
      }
    }
    response += '\n';
  }

  // Global defaults
  response += '*Global Defaults:*\n';
  response += `  Provider: ${global.defaultProvider}\n`;
  response += `  Model: ${global.defaultModel}\n`;
  response += `  Latency: ${global.defaultLatencyMode}\n`;
  response += '\n';

  // Health status (attempt to check, but don't reveal errors)
  try {
    const statuses = await getAllProviderStatuses();
    response += '*Provider Health:*\n';
    for (const status of statuses) {
      if (status.available) {
        response += `  ✓ *${status.provider}*: Available`;
        if (status.latencyMs) {
          response += ` (${status.latencyMs}ms)`;
        }
        response += '\n';
      } else {
        response += `  ✗ *${status.provider}*: Unavailable\n`;
      }
    }
  } catch {
    // Don't expose errors in status
    response += '*Provider Health:*\n  Could not retrieve health status.\n';
  }

  return {
    success: true,
    response,
  };
}

export const providerStatusCommand: Command = {
  ...providerStatusCommandDefinition,
  handler: handleProviderStatus,
};
