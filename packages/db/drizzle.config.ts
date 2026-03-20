import type { Config } from '@pai/config';

// Drizzle config for migrations
export function createDrizzleConfig(config: Config) {
  return {
    schema: './packages/db/src/index.ts',
    out: './migrations',
    driver: 'pg',
    dbCredentials: {
      host: config.postgres.host,
      port: config.postgres.port,
      user: config.postgres.user,
      password: config.postgres.password,
      database: config.postgres.db,
    },
  };
}
