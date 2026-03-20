import type { Config } from '@pai/config';
export declare function createDrizzleConfig(config: Config): {
    schema: string;
    out: string;
    driver: string;
    dbCredentials: {
        host: any;
        port: any;
        user: any;
        password: any;
        database: any;
    };
};
//# sourceMappingURL=drizzle.config.d.ts.map