import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { getPool } from '@pai/db';
import { getRedisConnection } from '@pai/jobs';
import { getGlobalSettings, listConfiguredProviders, hasApiKey } from '@pai/core';
import {
  formatSection,
  formatSubsection,
  formatKV,
  formatStatus,
  formatDivider,
  escapeHtml,
} from '../../utils/format.js';
import { logAuditEvent } from '@pai/core';

export const healthcheckCommandDefinition: CommandDefinition = {
  name: 'healthcheck',
  description: 'Detailed health check of all services',
  usage: '/healthcheck',
  scope: 'dm',
  guard: 'admin',
};

interface ServiceHealth {
  name: string;
  status: 'up' | 'down' | 'degraded';
  latencyMs?: number;
  details?: string;
}

export async function handleHealthcheck(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const startTime = Date.now();
  const services: ServiceHealth[] = [];

  // Log audit
  logAuditEvent({
    action: 'diagnostics_run',
    actorId: context.userId.toString(),
    actorUsername: context.username,
    chatId: context.chatId.toString(),
    details: { command: 'healthcheck' },
    success: true,
  });

  // Check Database
  try {
    const pool = getPool();
    const client = await pool.connect();
    const before = Date.now();
    await client.query('SELECT 1');
    const latency = Date.now() - before;
    client.release();
    services.push({
      name: 'PostgreSQL',
      status: latency < 1000 ? 'up' : 'degraded',
      latencyMs: latency,
      details: latency < 100 ? 'Excellent' : latency < 500 ? 'Good' : 'Slow',
    });
  } catch (error) {
    services.push({
      name: 'PostgreSQL',
      status: 'down',
      details: error instanceof Error ? error.message : 'Connection failed',
    });
  }

  // Check Redis
  try {
    const redis = getRedisConnection();
    const before = Date.now();
    await redis.ping();
    const latency = Date.now() - before;
    services.push({
      name: 'Redis',
      status: latency < 100 ? 'up' : 'degraded',
      latencyMs: latency,
      details: latency < 50 ? 'Excellent' : latency < 200 ? 'Good' : 'Slow',
    });
  } catch (error) {
    services.push({
      name: 'Redis',
      status: 'down',
      details: error instanceof Error ? error.message : 'Connection failed',
    });
  }

  // Check LLM Providers
  const providers: Array<'groq' | 'openrouter' | 'openai' | 'anthropic'> = ['groq', 'openrouter', 'openai', 'anthropic'];
  for (const provider of providers) {
    const hasKey = hasApiKey(provider);
    services.push({
      name: `${provider.charAt(0).toUpperCase() + provider.slice(1)} API`,
      status: hasKey ? 'up' : 'down',
      details: hasKey ? 'API key configured' : 'No API key',
    });
  }

  // Build response
  let text = formatSection('🏥 Pai Health Check');
  text += formatDivider() + '\n';
  text += `Checked: ${new Date().toISOString()}\n`;

  // Overall Status
  const allUp = services.filter(s => s.status === 'up').length;
  const total = services.length;
  const overallStatus = services.every(s => s.status === 'up')
    ? '✅ All Systems Operational'
    : services.every(s => s.status === 'down')
    ? '❌ Systems Down'
    : '⚠️ Partial Degradation';

  text += formatSubsection('Overall Status');
  text += `🎯 <b>${overallStatus}</b>\n`;
  text += `${allUp}/${total} services operational\n`;

  // Service Details
  text += formatSubsection('Service Details');

  for (const service of services) {
    const icon = service.status === 'up' ? '✅' : service.status === 'degraded' ? '⚠️' : '❌';
    let line = `${icon} <b>${escapeHtml(service.name)}</b>`;
    if (service.latencyMs !== undefined) {
      line += ` (${service.latencyMs}ms)`;
    }
    if (service.details) {
      line += `\n   ${service.details}`;
    }
    text += `\n${line}`;
  }

  // Quick Stats
  text += formatSubsection('Quick Stats');

  const globalSettings = getGlobalSettings();
  const configuredProviders = listConfiguredProviders();

  const stats = [
    ['Configured Providers', configuredProviders.length.toString()],
    ['Default Provider', globalSettings.defaultProvider],
    ['Latency Mode', globalSettings.defaultLatencyMode],
    ['Check Duration', `${Date.now() - startTime}ms`],
  ];

  for (const [key, value] of stats) {
    text += formatKV(key, value);
  }

  return {
    success: true,
    response: text,
    replyTo: ctx.message?.message_id,
  };
}

export const healthcheckCommand: Command = {
  ...healthcheckCommandDefinition,
  handler: handleHealthcheck,
};
