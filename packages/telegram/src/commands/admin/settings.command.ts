import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { chatSettingsService } from '../../services/chatSettings.service.js';
import { getEffectiveSettings, getProviderStatus, PROVIDER_DISPLAY_NAMES, getLatencyModeDescription } from '@pai/core';
import { PERSONAS } from '@pai/core';
import {
  formatSection,
  formatSubsection,
  formatKV,
  formatStatus,
  escapeHtml,
  formatDivider,
} from '../../utils/format.js';
import { logAuditEvent } from '@pai/core';

export const settingsCommandDefinition: CommandDefinition = {
  name: 'settings',
  description: 'Show current chat and provider settings',
  usage: '/settings',
  scope: 'global',
  guard: 'admin',
};

export async function handleSettings(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const chatId = context.chatId.toString();

  // Get chat settings
  const chatSettings = await chatSettingsService.getSettings(chatId);

  // Get provider settings
  const providerSettings = getEffectiveSettings(chatId);

  // Build response
  let text = formatSection('⚙️ Pai Settings');
  text += formatDivider() + '\n';

  // Chat Settings
  text += formatSubsection('Chat Configuration');
  text += formatKV('Auto-Reply', chatSettings.autoReply ? 'Enabled' : 'Disabled');
  text += formatKV('Mentions Only', chatSettings.mentionsOnly ? 'Yes' : 'No');
  text += formatKV('Rate Limit', `${chatSettings.rateLimit} msg/min`);
  text += formatKV('Cooldown', `${chatSettings.cooldownSeconds}s`);
  text += formatKV('Anti-Spam', chatSettings.antiSpamEnabled ? 'Enabled' : 'Disabled');

  // Provider Settings
  text += '\n' + formatSubsection('LLM Provider');
  text += formatKV('Provider', PROVIDER_DISPLAY_NAMES[providerSettings.provider] || providerSettings.provider);
  text += formatKV('Model', providerSettings.model);

  const latencyDesc = getLatencyModeDescription(providerSettings.latencyMode);
  text += formatKV('Latency Mode', `${providerSettings.latencyMode} (${latencyDesc})`);

  if (providerSettings.fallbackProvider) {
    text += formatKV('Fallback', PROVIDER_DISPLAY_NAMES[providerSettings.fallbackProvider] || providerSettings.fallbackProvider);
  }

  // Provider Status
  text += '\n' + formatSubsection('Provider Status');
  const providers: Array<'groq' | 'openrouter' | 'openai' | 'anthropic'> = ['groq', 'openrouter', 'openai', 'anthropic'];
  for (const provider of providers) {
    const status = getProviderStatus(provider);
    const configured = status.configured ? '✅' : '❌';
    const keyInfo = status.displayKey ? ` (${status.displayKey})` : '';
    text += `\n${configured} <b>${provider}</b>${keyInfo}`;
  }

  // Persona Settings (would need to be stored per-chat)
  text += '\n' + formatSubsection('Personality');
  const defaultPersona = PERSONAS.pai;
  text += formatKV('Default Persona', defaultPersona.displayName);
  text += formatKV('Description', defaultPersona.description);

  // Admin Info
  text += '\n' + formatSubsection('Administration');
  text += formatKV('Chat Admins', chatSettings.admins.length || 'None');
  text += formatKV('Your ID', context.userId);
  text += formatKV('Global Admin', context.isGlobalAdmin ? 'Yes' : 'No');

  // Log audit
  logAuditEvent({
    action: 'diagnostics_run',
    actorId: context.userId.toString(),
    actorUsername: context.username,
    chatId: context.chatId.toString(),
    details: { command: 'settings' },
    success: true,
  });

  return {
    success: true,
    response: text,
    replyTo: ctx.message?.message_id,
  };
}

export const settingsCommand: Command = {
  ...settingsCommandDefinition,
  handler: handleSettings,
};
