import { ApiErrorCodes } from 'common/accounts';
import cors from 'cors';
import express, { type Express } from 'express';
import { getLeaderboard } from '../accounts/leaderboard.js';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import type { Catalogue } from '../games/catalogue.js';
import { readGameId, withSession } from './accountGuard.js';
import { jsonErrorHandler, sendError } from './httpErrors.js';

export function setupLeaderboardRoutes(
    app: Express,
    options: AccountsOptions,
    catalogue: Catalogue,
): void {
    const router = express.Router();
    router.use(cors({ origin: options.corsOrigin, methods: ['GET'] }));

    router.get(
        '/:gameId/leaderboard',
        withSession(options, async (req, res, db, session) => {
            const gameId = readGameId(req);
            if (!catalogue.get(gameId)) {
                sendError(res, ApiErrorCodes.unknownGame);
                return;
            }
            res.json(await getLeaderboard(db, gameId, session.user._id));
        }),
    );

    router.use(jsonErrorHandler);
    app.use('/api/games', router);
}
