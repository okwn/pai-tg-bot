/**
 * Optimized HTTP Client for LLM Providers
 * Connection pooling, keep-alive, and timeout management
 */

interface KeepAliveAgent {
  keepAlive: boolean;
  maxSockets: number;
  maxFreeSockets: number;
  timeout: number;
}

interface ClientOptions {
  keepAlive?: boolean;
  maxConnections?: number;
  connectTimeout?: number;
  requestTimeout?: number;
}

/**
 * Create an optimized fetch with connection reuse
 */
export function createOptimizedClient(options: ClientOptions = {}) {
  const {
    keepAlive = true,
    maxConnections = 50,
    connectTimeout = 10000,
    requestTimeout = 60000,
  } = options;

  // Create a custom agent class for Node.js fetch
  // This is a simplified version - in production use undici or node-fetch with agent

  return {
    /**
     * Make a request with timeout
     */
    async fetchWithTimeout(
      url: string,
      init: RequestInit,
      timeoutMs: number = requestTimeout
    ): Promise<Response> {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);

      try {
        const response = await fetch(url, {
          ...init,
          signal: controller.signal,
        });
        return response;
      } finally {
        clearTimeout(timeout);
      }
    },

    /**
     * Make a POST request with JSON body
     */
    async postJson<T>(
      url: string,
      body: Record<string, unknown>,
      headers: Record<string, string>,
      timeoutMs: number = requestTimeout
    ): Promise<T> {
      const response = await this.fetchWithTimeout(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify(body),
      }, timeoutMs);

      if (!response.ok) {
        const error = await response.text();
        throw new Error(`HTTP ${response.status}: ${error}`);
      }

      return response.json() as Promise<T>;
    },
  };
}

/**
 * Agent configuration for HTTP keep-alive
 */
export const HTTP_AGENT_CONFIG: KeepAliveAgent = {
  keepAlive: true,
  maxSockets: 100,
  maxFreeSockets: 20,
  timeout: 60000,
};

/**
 * Pool manager for managing multiple provider connections
 */
class ConnectionPoolManager {
  private pools: Map<string, {
    active: number;
    idle: number;
    total: number;
  }> = new Map();

  /**
   * Record connection use
   */
  recordConnection(provider: string, active: boolean): void {
    const pool = this.pools.get(provider) || { active: 0, idle: 0, total: 0 };
    if (active) {
      pool.active++;
    } else {
      pool.active = Math.max(0, pool.active - 1);
      pool.idle++;
    }
    pool.total++;
    this.pools.set(provider, pool);
  }

  /**
   * Release a connection back to the pool
   */
  releaseConnection(provider: string): void {
    const pool = this.pools.get(provider);
    if (pool) {
      pool.active = Math.max(0, pool.active - 1);
      pool.idle++;
    }
  }

  /**
   * Get pool stats
   */
  getPoolStats(provider: string): { active: number; idle: number; total: number } | null {
    return this.pools.get(provider) || null;
  }

  /**
   * Get all pool stats
   */
  getAllPoolStats(): Record<string, { active: number; idle: number; total: number }> {
    const stats: Record<string, { active: number; idle: number; total: number }> = {};
    for (const [provider, pool] of this.pools) {
      stats[provider] = { ...pool };
    }
    return stats;
  }
}

// Singleton
const poolManager = new ConnectionPoolManager();

export function getConnectionPoolManager(): ConnectionPoolManager {
  return poolManager;
}

/**
 * Prewarm connections to a provider
 */
export async function prewarmConnection(
  provider: string,
  baseUrl: string
): Promise<void> {
  try {
    // Make a lightweight request to establish connection
    const response = await fetch(baseUrl, {
      method: 'HEAD',
      headers: {
        'User-Agent': 'Pai-Bot/1.0',
      },
    });
    poolManager.recordConnection(provider, true);
  } catch {
    // Connection failed, that's okay
  }
}

/**
 * Create HTTP headers with common settings
 */
export function createRequestHeaders(apiKey: string, extraHeaders?: Record<string, string>): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`,
    'User-Agent': 'Pai-Bot/1.0',
    'Accept': 'application/json',
    ...extraHeaders,
  };
}
