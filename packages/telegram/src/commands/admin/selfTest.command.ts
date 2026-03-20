import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import { getPool } from '@pai/db';
import { getRedisConnection } from '@pai/jobs';
import {
  getGlobalSettings,
  listConfiguredProviders,
  hasApiKey,
  getEffectiveSettings,
  PROVIDER_DISPLAY_NAMES,
  getLatencyConfig,
} from '@pai/core';
import { getCircuitStats, getCircuitBreakerState } from '@pai/core';
import {
  formatSection,
  formatSubsection,
  formatKV,
  formatStatus,
  formatDivider,
  formatTableHeader,
  formatTableRow,
  formatProgressBar,
  formatDuration,
  escapeHtml,
} from '../../utils/format.js';
import { logAuditEvent } from '@pai/core';

export const selfTestCommandDefinition: CommandDefinition = {
  name: 'selftest',
  description: 'Run comprehensive self-test diagnostics',
  usage: '/selftest',
  scope: 'dm',
  guard: 'admin',
};

interface TestResult {
  category: string;
  name: string;
  passed: boolean;
  details?: string;
  warning?: string;
}

export async function handleSelfTest(ctx: Context, context: CommandContext): Promise<CommandResult> {
  const results: TestResult[] = [];
  let passedCount = 0;
  let failedCount = 0;
  let warningCount = 0;

  // Log audit
  logAuditEvent({
    action: 'self_test_run',
    actorId: context.userId.toString(),
    actorUsername: context.username,
    chatId: context.chatId.toString(),
    details: { command: 'selftest' },
    success: true,
  });

  // === Environment Tests ===
  const envResults: TestResult[] = [];

  // Telegram Token
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
  envResults.push({
    category: 'Environment',
    name: 'Telegram Bot Token',
    passed: !!telegramToken && telegramToken.length > 10,
    details: telegramToken ? `Configured (${telegramToken.slice(0, 5)}...)` : 'Missing',
  });

  // Database URL
  const dbUrl = process.env.DATABASE_URL;
  envResults.push({
    category: 'Environment',
    name: 'Database URL',
    passed: !!dbUrl && dbUrl.startsWith('postgresql'),
    details: dbUrl ? 'Configured' : 'Missing',
  });

  // Redis URL
  const redisUrl = process.env.REDIS_URL || process.env.REDIS_HOST;
  envResults.push({
    category: 'Environment',
    name: 'Redis Configuration',
    passed: !!redisUrl,
    details: redisUrl ? 'Configured' : 'Using defaults',
  });

  // Encryption Key
  const encKey = process.env.ENCRYPTION_KEY;
  envResults.push({
    category: 'Environment',
    name: 'Encryption Key',
    passed: !!encKey && encKey.length === 64,
    details: encKey ? `Set (${encKey.length} chars)` : 'Missing',
    warning: !encKey ? 'API keys will not be encrypted' : undefined,
  });

  // === Database Tests ===
  const dbResults: TestResult[] = [];

  try {
    const pool = getPool();
    const client = await pool.connect();
    try {
      const before = Date.now();
      await client.query('SELECT 1');
      const latency = Date.now() - before;

      dbResults.push({
        category: 'Database',
        name: 'PostgreSQL Connection',
        passed: true,
        details: `Connected (${latency}ms)`,
      });

      // Check tables exist
      try {
        await client.query('SELECT 1 FROM information_schema.tables WHERE table_schema = $1', ['public']);
        dbResults.push({
          category: 'Database',
          name: 'Database Tables',
          passed: true,
          details: 'Accessible',
        });
      } catch {
        dbResults.push({
          category: 'Database',
          name: 'Database Tables',
          passed: false,
          details: 'Cannot access tables',
        });
      }
    } finally {
      client.release();
    }
  } catch (error) {
    dbResults.push({
      category: 'Database',
      name: 'PostgreSQL Connection',
      passed: false,
      details: error instanceof Error ? error.message : 'Connection failed',
    });
  }

  // === Redis Tests ===
  const redisResults: TestResult[] = [];

  try {
    const redis = getRedisConnection();
    const before = Date.now();
    await redis.ping();
    const latency = Date.now() - before;

    redisResults.push({
      category: 'Redis',
      name: 'Redis Connection',
      passed: true,
      details: `Connected (${latency}ms)`,
    });

    // Test basic operations
    try {
      await redis.set('test_key', 'test_value', 'EX', 10);
      const value = await redis.get('test_key');
      await redis.del('test_key');

      redisResults.push({
        category: 'Redis',
        name: 'Redis Operations',
        passed: value === 'test_value',
        details: value === 'test_value' ? 'Read/Write OK' : 'Read/Write failed',
      });
    } catch {
      redisResults.push({
        category: 'Redis',
        name: 'Redis Operations',
        passed: false,
        details: 'Basic operations failed',
      });
    }
  } catch (error) {
    redisResults.push({
      category: 'Redis',
      name: 'Redis Connection',
      passed: false,
      details: error instanceof Error ? error.message : 'Connection failed',
    });
  }

  // === Provider Tests ===
  const providerResults: TestResult[] = [];

  const providers: Array<'groq' | 'openrouter' | 'openai' | 'anthropic'> = ['groq', 'openrouter', 'openai', 'anthropic'];
  for (const provider of providers) {
    const hasKey = hasApiKey(provider);
    const state = getCircuitBreakerState(provider);

    providerResults.push({
      category: 'Providers',
      name: `${provider.charAt(0).toUpperCase() + provider.slice(1)}`,
      passed: hasKey,
      details: hasKey ? `Configured (circuit: ${state})` : 'No API key',
      warning: !hasKey ? `Set with /apikey_set ${provider} <key>` : undefined,
    });
  }

  // === Configuration Tests ===
  const configResults: TestResult[] = [];

  try {
    const globalSettings = getGlobalSettings();
    const effectiveSettings = getEffectiveSettings(null);

    configResults.push({
      category: 'Configuration',
      name: 'Global Settings',
      passed: true,
      details: `Provider: ${globalSettings.defaultProvider}`,
    });

    configResults.push({
      category: 'Configuration',
      name: 'Latency Mode',
      passed: ['ultra', 'balanced', 'quality'].includes(globalSettings.defaultLatencyMode),
      details: `${globalSettings.defaultLatencyMode} (${formatDuration(getLatencyConfig(globalSettings.defaultLatencyMode).timeoutMs)} timeout)`,
    });

    configResults.push({
      category: 'Configuration',
      name: 'Configured Providers',
      passed: listConfiguredProviders().length > 0,
      details: `${listConfiguredProviders().length} provider(s) configured`,
      warning: listConfiguredProviders().length === 0 ? 'At least one provider required' : undefined,
    });
  } catch (error) {
    configResults.push({
      category: 'Configuration',
      name: 'Settings Load',
      passed: false,
      details: error instanceof Error ? error.message : 'Failed to load',
    });
  }

  // === Consolidate Results ===
  const allResults = [...envResults, ...dbResults, ...redisResults, ...providerResults, ...configResults];

  for (const result of allResults) {
    if (result.passed) {
      passedCount++;
    } else {
      failedCount++;
    }
    if (result.warning) {
      warningCount++;
    }
  }

  // Build Response
  let text = formatSection('🧪 Pai Self-Test Report');
  text += formatDivider() + '\n';
  text += `Run at: ${new Date().toISOString()}\n`;

  // Summary
  const summaryIcon = failedCount === 0 ? '✅' : warningCount > 0 ? '⚠️' : '❌';
  text += formatSubsection('Summary');
  text += `\n${summaryIcon} <b>${passedCount} passed</b>, `;
  text += failedCount > 0 ? `<b>${failedCount} failed</b>, ` : '';
  text += warningCount > 0 ? `<b>${warningCount} warnings</b>` : '';
  text += '\n';

  // Environment Results
  text += formatSubsection('Environment');
  for (const r of envResults) {
    const icon = r.passed ? '✅' : '❌';
    text += `\n${icon} <b>${escapeHtml(r.name)}</b>`;
    if (r.details) text += `: ${r.details}`;
    if (r.warning) text += `\n   ⚠️ ${r.warning}`;
  }

  // Database Results
  text += formatSubsection('Database');
  for (const r of dbResults) {
    const icon = r.passed ? '✅' : '❌';
    text += `\n${icon} <b>${escapeHtml(r.name)}</b>`;
    if (r.details) text += `: ${r.details}`;
    if (r.warning) text += `\n   ⚠️ ${r.warning}`;
  }

  // Redis Results
  text += formatSubsection('Redis');
  for (const r of redisResults) {
    const icon = r.passed ? '✅' : '❌';
    text += `\n${icon} <b>${escapeHtml(r.name)}</b>`;
    if (r.details) text += `: ${r.details}`;
    if (r.warning) text += `\n   ⚠️ ${r.warning}`;
  }

  // Provider Results
  text += formatSubsection('LLM Providers');
  for (const r of providerResults) {
    const icon = r.passed ? '✅' : '❌';
    text += `\n${icon} <b>${escapeHtml(r.name)}</b>`;
    if (r.details) text += `: ${r.details}`;
    if (r.warning) text += `\n   ⚠️ ${r.warning}`;
  }

  // Configuration Results
  text += formatSubsection('Configuration');
  for (const r of configResults) {
    const icon = r.passed ? '✅' : '❌';
    text += `\n${icon} <b>${escapeHtml(r.name)}</b>`;
    if (r.details) text += `: ${r.details}`;
    if (r.warning) text += `\n   ⚠️ ${r.warning}`;
  }

  // Overall Verdict
  text += '\n' + formatDivider() + '\n';
  if (failedCount === 0 && warningCount === 0) {
    text += '✅ <b>All checks passed! Pai is ready to operate.</b>\n';
  } else if (failedCount === 0) {
    text += '⚠️ <b>Pai can operate, but review warnings above.</b>\n';
  } else {
    text += '❌ <b>Some checks failed. Please fix before using Pai.</b>\n';
  }

  return {
    success: failedCount === 0,
    response: text,
    replyTo: ctx.message?.message_id,
  };
}

export const selfTestCommand: Command = {
  ...selfTestCommandDefinition,
  handler: handleSelfTest,
};
