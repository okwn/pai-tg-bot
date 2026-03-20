import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  getProviderStatus,
  hasApiKey,
  getGlobalSettings,
  listConfiguredProviders,
  PROVIDER_DISPLAY_NAMES,
  getLatencyConfig,
} from '@pai/core';
import { getCircuitStats, getCircuitBreakerState } from '@pai/core';
import { getAggregatedMetrics } from '@pai/core';
import {
  formatSection,
  formatSubsection,
  formatKV,
  formatDivider,
  formatProgressBar,
  formatDuration,
  escapeHtml,
} from '../../utils/format.js';
import { logAuditEvent } from '@pai/core';

export const diagnosticsCommandDefinition: CommandDefinition = {
  name: 'diagnostics',
  description: 'Show provider and service diagnostics',
  usage: '/diagnostics',
  scope: 'dm',
  guard: 'admin',
};

export async function handleDiagnostics(ctx: Context, context: CommandContext): Promise<CommandResult> {
  // Log audit
  logAuditEvent({
    action: 'diagnostics_run',
    actorId: context.userId.toString(),
    actorUsername: context.username,
    chatId: context.chatId.toString(),
    details: { command: 'diagnostics' },
    success: true,
  });

  const globalSettings = getGlobalSettings();
  const configuredProviders = listConfiguredProviders();

  let text = formatSection('🔍 Pai Diagnostics');
  text += formatDivider() + '\n';
  text += `Generated: ${new Date().toISOString()}\n`;

  // Provider Configuration
  text += formatSubsection('Provider Configuration');

  const allProviders: Array<'groq' | 'openrouter' | 'openai' | 'anthropic'> = ['groq', 'openrouter', 'openai', 'anthropic'];
  for (const provider of allProviders) {
    const hasKey = hasApiKey(provider);
    const status = getProviderStatus(provider);
    const isDefault = globalSettings.defaultProvider === provider;

    const icon = hasKey ? '✅' : '❌';
    const defaultTag = isDefault ? ' [DEFAULT]' : '';

    let line = `${icon} <b>${provider}</b>`;
    if (hasKey && status.displayKey) {
      line += ` ${status.displayKey}`;
    }
    line += defaultTag;
    text += `\n${line}`;
  }

  // Active Settings
  text += '\n' + formatSubsection('Active Settings');
  text += formatKV('Default Provider', globalSettings.defaultProvider);
  text += formatKV('Default Model', globalSettings.defaultModel);
  text += formatKV('Latency Mode', globalSettings.defaultLatencyMode);

  const latencyConfig = getLatencyConfig(globalSettings.defaultLatencyMode);
  text += formatKV('Timeout', formatDuration(latencyConfig.timeoutMs));
  text += formatKV('Max Retries', latencyConfig.maxRetries);

  // Circuit Breaker Status
  text += '\n' + formatSubsection('Circuit Breaker Status');

  for (const provider of configuredProviders) {
    const state = getCircuitBreakerState(provider);
    const stats = getCircuitStats(provider);

    const stateIcon = {
      closed: '🟢',
      open: '🔴',
      'half-open': '🟡',
    }[state] || '⚪';

    text += `\n${stateIcon} <b>${provider}</b>:`;
    text += ` ${state}`;
    if (stats) {
      text += ` (fails: ${stats.failures}, successes: ${stats.successes})`;
    }
  }

  // Performance Metrics
  text += '\n' + formatSubsection('Performance Metrics');

  try {
    const metrics = getAggregatedMetrics();

    if (metrics && metrics.length > 0) {
      // Show key stages
      const stageWidths = [20, 8, 8, 8];
      text += `\n<b>${'Stage'.padEnd(20)} │ ${'Count'.padEnd(8)} │ ${'Avg ms'.padEnd(8)} │ P95 ms</b>`;
      text += `\n${'─'.repeat(60)}`;

      for (const m of metrics.slice(0, 8)) {
        const stage = m.stage.padEnd(20);
        const count = String(m.samples).padEnd(8);
        const avg = m.avgMs.toFixed(1).padEnd(8);
        const p95 = m.p95Ms.toFixed(1).padEnd(8);
        text += `\n${stage} │ ${count} │ ${avg} │ ${p95}`;
      }
    } else {
      text += '\n<i>No metrics available yet</i>';
    }
  } catch {
    text += '\n<i>Metrics unavailable</i>';
  }

  // Configured Providers Count
  text += '\n' + formatSubsection('Summary');
  text += formatKV('Configured Providers', configuredProviders.length);
  text += formatKV('Active Provider', globalSettings.defaultProvider);

  const fallbackConfigured = globalSettings.defaultFallbackProvider
    ? hasApiKey(globalSettings.defaultFallbackProvider)
    : false;
  text += formatKV('Fallback Configured', fallbackConfigured ? 'Yes' : 'No');

  return {
    success: true,
    response: text,
    replyTo: ctx.message?.message_id,
  };
}

export const diagnosticsCommand: Command = {
  ...diagnosticsCommandDefinition,
  handler: handleDiagnostics,
};
