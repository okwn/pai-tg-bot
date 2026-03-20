/**
 * Latency Mode Command
 * /latency_mode <ultra|balanced|quality> - Set latency/quality preference
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  updateChatSettings,
  getEffectiveSettings,
  getLatencyModeDescription,
  getLatencyConfig,
  type LatencyMode,
} from '@pai/core/src/services/providerSettings.service.js';

export const latencyModeCommandDefinition: CommandDefinition = {
  name: 'latency_mode',
  description: 'Set latency/quality preference (DM only, admin only)',
  usage: '/latency_mode <ultra|balanced|quality>',
  scope: 'dm',
  guard: 'admin',
  aliases: ['latency', 'latency_mode'],
};

const VALID_MODES: LatencyMode[] = ['ultra', 'balanced', 'quality'];

export async function handleLatencyMode(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase() as LatencyMode;
  const chatIdStr = String(context.chatId);

  // Get current settings
  const current = getEffectiveSettings(chatIdStr);

  // If no args, show current mode and options
  if (!args) {
    const modesList = VALID_MODES.map(m => {
      const desc = getLatencyModeDescription(m);
      const config = getLatencyConfig(m);
      const isCurrent = m === current.latencyMode ? ' (current)' : '';
      return `  • *${m}*${isCurrent}: ${desc}\n    Timeout: ${config.timeoutMs / 1000}s, Retries: ${config.maxRetries}`;
    }).join('\n\n');

    return {
      success: false,
      response: `*Latency Modes*\n\nCurrent: *${current.latencyMode}*\n\n${modesList}`,
    };
  }

  // Validate mode
  if (!VALID_MODES.includes(args)) {
    return {
      success: false,
      response: `Invalid mode: *${args}*\n\nValid modes: ${VALID_MODES.join(', ')}\n\n` +
        `*ultra*: Fastest response, lower reasoning depth\n` +
        `*balanced*: Moderate speed and quality\n` +
        `*quality*: Higher reasoning depth, slower responses`,
    };
  }

  // Update settings
  const settings = updateChatSettings(chatIdStr, { latencyMode: args });
  const config = getLatencyConfig(args);

  return {
    success: true,
    response: `Latency mode set to *${settings.latencyMode}*\n\n` +
      `${getLatencyModeDescription(settings.latencyMode)}\n\n` +
      `Timeout: ${config.timeoutMs / 1000}s\n` +
      `Max retries: ${config.maxRetries}`,
  };
}

export const latencyModeCommand: Command = {
  ...latencyModeCommandDefinition,
  handler: handleLatencyMode,
};
