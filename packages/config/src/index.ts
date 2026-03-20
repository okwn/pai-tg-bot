import { z } from 'zod';

// Application schema
const appSchema = z.object({
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

// Telegram schema
const telegramSchema = z.object({
  botToken: z.string().min(1),
  webhookSecret: z.string().min(1),
  webhookPath: z.string().default('/webhook/telegram'),
});

// Fastify schema
const fastifySchema = z.object({
  host: z.string().default('0.0.0.0'),
  port: z.number().default(3000),
});

// PostgreSQL schema
const postgresSchema = z.object({
  host: z.string().default('localhost'),
  port: z.number().default(5432),
  user: z.string(),
  password: z.string(),
  db: z.string(),
});

// Redis schema
const redisSchema = z.object({
  host: z.string().default('localhost'),
  port: z.number().default(6379),
  password: z.string().optional(),
});

// LLM Provider schemas
const anthropicSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default('claude-sonnet-4-20250514'),
});

const openaiSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default('gpt-4o-mini'),
});

const groqSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default('llama-3.1-8b-instant'),
});

const openrouterSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().default('anthropic/claude-3-haiku'),
});

// Bot schema
const botSchema = z.object({
  name: z.string().default('Pai'),
  persona: z.string().default('pai'),
  autoReply: z.boolean().default(true),
});

// Latency mode schema
const latencyModeSchema = z.enum(['ultra', 'balanced', 'quality']).default('balanced');

// Full config schema
const configSchema = z.object({
  app: appSchema,
  telegram: telegramSchema,
  fastify: fastifySchema,
  postgres: postgresSchema,
  redis: redisSchema,
  anthropic: anthropicSchema,
  openai: openaiSchema,
  groq: groqSchema,
  openrouter: openrouterSchema,
  llmProvider: z.enum(['anthropic', 'openai', 'groq', 'openrouter']).default('groq'),
  latencyMode: latencyModeSchema,
  bot: botSchema,
});

export type Config = z.infer<typeof configSchema>;
export type AppConfig = z.infer<typeof appSchema>;
export type TelegramConfig = z.infer<typeof telegramSchema>;
export type FastifyConfig = z.infer<typeof fastifySchema>;
export type PostgresConfig = z.infer<typeof postgresSchema>;
export type RedisConfig = z.infer<typeof redisSchema>;
export type AnthropicConfig = z.infer<typeof anthropicSchema>;
export type OpenAIConfig = z.infer<typeof openaiSchema>;
export type GroqConfig = z.infer<typeof groqSchema>;
export type OpenrouterConfig = z.infer<typeof openrouterSchema>;
export type BotConfig = z.infer<typeof botSchema>;
export type LatencyMode = z.infer<typeof latencyModeSchema>;

// Runtime config storage
let runtimeConfig: Config | null = null;

/**
 * Load configuration from environment variables.
 * Throws if required variables are missing.
 */
export function loadConfig(): Config {
  if (runtimeConfig) return runtimeConfig;

  const rawConfig = {
    app: {
      nodeEnv: process.env.NODE_ENV || 'development',
      logLevel: (process.env.LOG_LEVEL as AppConfig['logLevel']) || 'info',
    },
    telegram: {
      botToken: process.env.TELEGRAM_BOT_TOKEN,
      webhookSecret: process.env.TELEGRAM_WEBHOOK_SECRET || crypto.randomUUID(),
      webhookPath: process.env.TELEGRAM_WEBHOOK_PATH || '/webhook/telegram',
    },
    fastify: {
      host: process.env.HOST || '0.0.0.0',
      port: parseInt(process.env.PORT || '3000', 10),
    },
    postgres: {
      host: process.env.POSTGRES_HOST || 'localhost',
      port: parseInt(process.env.POSTGRES_PORT || '5432', 10),
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      db: process.env.POSTGRES_DB,
    },
    redis: {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      password: process.env.REDIS_PASSWORD || undefined,
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-20250514',
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    },
    groq: {
      apiKey: process.env.GROQ_API_KEY,
      model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
    },
    openrouter: {
      apiKey: process.env.OPENROUTER_API_KEY,
      model: process.env.OPENROUTER_MODEL || 'anthropic/claude-3-haiku',
    },
    llmProvider: (process.env.LLM_PROVIDER as Config['llmProvider']) || 'groq',
    latencyMode: (process.env.LATENCY_MODE as Config['latencyMode']) || 'balanced',
    bot: {
      name: process.env.BOT_NAME || 'Pai',
      persona: process.env.BOT_PERSONA || 'pai',
      autoReply: process.env.AUTO_REPLY_ENABLED !== 'false',
    },
  };

  const result = configSchema.safeParse(rawConfig);

  if (!result.success) {
    const errors = result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`);
    throw new Error(`Configuration validation failed:\n${errors.join('\n')}`);
  }

  runtimeConfig = result.data;
  return runtimeConfig;
}

/**
 * Get the loaded config. Throws if not yet loaded.
 */
export function getConfig(): Config {
  if (!runtimeConfig) {
    throw new Error('Config not loaded. Call loadConfig() first.');
  }
  return runtimeConfig;
}

/**
 * Reset config (useful for testing)
 */
export function resetConfig(): void {
  runtimeConfig = null;
}
