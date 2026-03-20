import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { getPool } from '@pai/db';
import { getRedisConnection } from '@pai/jobs';

interface HealthStatus {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: string;
  services: {
    database: 'up' | 'down';
    redis: 'up' | 'down';
  };
  uptime: number;
}

const healthRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  const startTime = Date.now();

  // Basic health check
  app.get('/', async () => {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  });

  // Detailed health check with service status
  app.get('/live', async () => {
    const pool = getPool();
    let dbStatus: 'up' | 'down' = 'down';
    let redisStatus: 'up' | 'down' = 'down';

    // Check database
    try {
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      dbStatus = 'up';
    } catch {
      dbStatus = 'down';
    }

    // Check Redis
    try {
      const redis = getRedisConnection();
      await redis.ping();
      redisStatus = 'up';
    } catch {
      redisStatus = 'down';
    }

    const allUp = dbStatus === 'up' && redisStatus === 'up';
    const status: HealthStatus = {
      status: allUp ? 'healthy' : dbStatus === 'up' ? 'degraded' : 'unhealthy',
      timestamp: new Date().toISOString(),
      services: {
        database: dbStatus,
        redis: redisStatus,
      },
      uptime: Math.floor((Date.now() - startTime) / 1000),
    };

    return status;
  });

  // Readiness check (is app ready to accept traffic)
  app.get('/ready', async (request, reply) => {
    try {
      const pool = getPool();
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();

      const redis = getRedisConnection();
      await redis.ping();

      return { ready: true };
    } catch (error) {
      reply.code(503);
      return { ready: false, error: 'Services not ready' };
    }
  });
};

export { healthRoutes };
