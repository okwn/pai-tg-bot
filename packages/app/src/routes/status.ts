import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { loadConfig } from '@pai/config';
import { getPool } from '@pai/db';
import { getRedisConnection } from '@pai/jobs';
import { getQueue } from '@pai/jobs';
import { QUEUE_NAMES } from '@pai/jobs';

interface BotStatusSummary {
  bot: {
    name: string;
    version: string;
    environment: string;
    uptime: number;
  };
  memory: {
    heapUsed: number;
    heapTotal: number;
    rss: number;
  };
  services: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
  };
  queues: {
    llmResponse: {
      waiting: number;
      active: number;
      completed: number;
      failed: number;
    };
  };
  config: {
    provider: string;
    model: string;
    logLevel: string;
  };
}

const statusRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Get full bot status summary
  app.get('/summary', async () => {
    const config = loadConfig();
    const startTime = Date.now();

    // Get database status
    let dbStatus: 'up' | 'down' = 'down';
    let poolHealthy = false;
    try {
      const pool = getPool();
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      dbStatus = 'up';
      poolHealthy = true;
    } catch {
      dbStatus = 'down';
    }

    // Get Redis status
    let redisStatus: 'up' | 'down' = 'down';
    try {
      const redis = getRedisConnection();
      await redis.ping();
      redisStatus = 'up';
    } catch {
      redisStatus = 'down';
    }

    // Get queue stats
    let queueStats = {
      waiting: 0,
      active: 0,
      completed: 0,
      failed: 0,
    };

    const llmQueue = getQueue(QUEUE_NAMES.LLM_RESPONSE);
    if (llmQueue) {
      try {
        const counts = await llmQueue.getJobCounts();
        queueStats = {
          waiting: counts.waiting || 0,
          active: counts.active || 0,
          completed: counts.completed || 0,
          failed: counts.failed || 0,
        };
      } catch {
        // Queue might not be ready yet
      }
    }

    const summary: BotStatusSummary = {
      bot: {
        name: config.bot.name,
        version: '0.1.0',
        environment: config.app.nodeEnv,
        uptime: Math.floor(process.uptime()),
      },
      memory: {
        heapUsed: Math.floor(process.memoryUsage().heapUsed / 1024 / 1024),
        heapTotal: Math.floor(process.memoryUsage().heapTotal / 1024 / 1024),
        rss: Math.floor(process.memoryUsage().rss / 1024 / 1024),
      },
      services: {
        database: dbStatus,
        redis: redisStatus,
      },
      queues: {
        llmResponse: queueStats,
      },
      config: {
        provider: config.llmProvider,
        model: config.llmProvider === 'anthropic' ? config.anthropic.model : config.openai.model,
        logLevel: config.app.logLevel,
      },
    };

    const responseTime = Date.now() - startTime;

    return {
      status: dbStatus === 'up' && redisStatus === 'up' ? 'healthy' : 'degraded',
      responseTime: `${responseTime}ms`,
      data: summary,
    };
  });

  // Simple ping endpoint
  app.get('/ping', async () => ({
    pong: true,
    timestamp: Date.now(),
  }));
};

export { statusRoutes };
