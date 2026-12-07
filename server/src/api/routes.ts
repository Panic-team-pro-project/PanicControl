import express, { type Express, type Request, type Response } from 'express';
import type { Catalogue } from '../games/catalogue.js';
import { setupGameFileRoutes } from './gameFiles.js';

export function setupRoutes(app: Express): void {
    app.get('/', (req: Request, res: Response) => {
        res.json({ message: 'Serveur Express + TS opérationnel ! 🚀' });
    });
}

export function createApp(options: { catalogue: Catalogue; sdkBundlePath: string }): Express {
    const app = express();
    setupRoutes(app);
    setupGameFileRoutes(app, options);
    return app;
}
