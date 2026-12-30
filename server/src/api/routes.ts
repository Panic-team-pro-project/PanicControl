import cors from 'cors';
import express, { type Express } from 'express';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import {
    authRateLimitMax,
    authRateLimitWindowMs,
    bcryptCost,
    corsOrigin,
    sessionTtlSeconds,
} from '../config.js';
import type { Catalogue } from '../games/catalogue.js';
import { setupAuthRoutes } from './authRoutes.js';
import { setupCatalogueRoutes } from './catalogueRoutes.js';
import { setupGameFileRoutes } from './gameFiles.js';
import { notFoundHandler } from './httpErrors.js';
import { setupLeaderboardRoutes } from './leaderboardRoutes.js';

const disabledAccounts: AccountsOptions = {
    getDb: () => null,
    jwtSecret: null,
    bcryptCost,
    sessionTtlSeconds,
    rateLimit: { windowMs: authRateLimitWindowMs, limit: authRateLimitMax },
    corsOrigin,
};

export function createApp(options: {
    catalogue: Catalogue;
    sdkBundlePath: string;
    accounts?: AccountsOptions;
}): Express {
    const app = express();
    // Health check used by Docker and the CI smoke test.
    app.get('/', (_req, res) => {
        res.json({ status: 'ok' });
    });
    setupGameFileRoutes(app, options);
    const accounts = options.accounts ?? disabledAccounts;
    setupAuthRoutes(app, accounts, options.catalogue);
    setupCatalogueRoutes(app, options.catalogue, accounts.corsOrigin);
    setupLeaderboardRoutes(app, accounts, options.catalogue);
    app.use('/api', cors({ origin: accounts.corsOrigin }), notFoundHandler);

    return app;
}
