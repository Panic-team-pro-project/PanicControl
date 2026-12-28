import type { GamesListResponse } from 'common/gameManifest';
import cors from 'cors';
import type { Express } from 'express';
import type { Catalogue } from '../games/catalogue.js';

export function setupCatalogueRoutes(app: Express, catalogue: Catalogue, corsOrigin: string): void {
    app.get('/api/games', cors({ origin: corsOrigin, methods: ['GET'] }), (_req, res) => {
        const body: GamesListResponse = {
            games: catalogue.list().map(({ id, name, achievements }) => ({
                id,
                name,
                ...(achievements ? { achievements } : {}),
            })),
        };
        res.json(body);
    });
}
