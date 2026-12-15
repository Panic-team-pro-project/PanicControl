import express, { type Express, type Request, type Response } from 'express';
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
import { setupGameFileRoutes } from './gameFiles.js';

export function setupRoutes(app: Express): void {
    app.get('/', (req: Request, res: Response) => {
        res.json({ message: 'Serveur Express + TS opérationnel ! 🚀' });
    });
}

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
    setupRoutes(app);
    setupGameFileRoutes(app, options);
    setupAuthRoutes(app, options.accounts ?? disabledAccounts);
    return app;
}
