/**
 * Model Set Command
 * /model_set <model> - Set the LLM model for this chat
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  updateChatSettings,
  getEffectiveSettings,
  getAvailableModels,
  isProviderAvailable,
  isValidModel,
} from '@pai/core/src/services/providerSettings.service.js';

export const modelSetCommandDefinition: CommandDefinition = {
  name: 'model_set',
  description: 'Set the LLM model for this chat (DM only, admin only)',
  usage: '/model_set <model>\nRun without args to see available models.',
  scope: 'dm',
  guard: 'admin',
  aliases: ['model_set', 'setmodel'],
};

export async function handleModelSet(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim();
  const chatIdStr = String(context.chatId);

  // Get current settings
  const current = getEffectiveSettings(chatIdStr);

  // If no args, show available models
  if (!args) {
    const models = getAvailableModels(current.provider);
    const modelsList = models.map(m => `  • ${m}`).join('\n');

    return {
      success: false,
      response: `Current model: *${current.model}*\nProvider: *${current.provider}*\n\nAvailable models for ${current.provider}:\n${modelsList}\n\nUsage: /model_set <model>`,
    };
  }

  const model = args.trim();

  // Validate model for current provider
  if (!isValidModel(current.provider, model)) {
    const models = getAvailableModels(current.provider);
    return {
      success: false,
      response: `Invalid model: *${model}*\n\nAvailable models for ${current.provider}:\n${models.join('\n')}`,
    };
  }

  // Update settings
  const settings = updateChatSettings(chatIdStr, { model });

  return {
    success: true,
    response: `Model set to *${settings.model}*\nProvider: *${settings.provider}*`,
  };
}

export const modelSetCommand: Command = {
  ...modelSetCommandDefinition,
  handler: handleModelSet,
};
