// Drizzle config for migrations
export function createDrizzleConfig(config) {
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
//# sourceMappingURL=drizzle.config.js.map