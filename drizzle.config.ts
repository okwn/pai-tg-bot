import { defineConfig } from 'drizzle-kit';
import { loadConfig } from '@pai/config';

const config = loadConfig();

export default defineConfig({
  schema: './packages/db/src/index.ts',
  out: './migrations',
  dialect: 'postgresql',
  dbCredentials: {
    host: config.postgres.host,
    port: config.postgres.port,
    user: config.postgres.user,
    password: config.postgres.password,
    database: config.postgres.db,
  },
});
