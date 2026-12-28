import { ApiErrorCodes } from 'common/accounts';
import cors from 'cors';
import express, { type Express, type Request } from 'express';
import { getLeaderboard } from '../accounts/leaderboard.js';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import type { Catalogue } from '../games/catalogue.js';
import { requireSession, withAccounts } from './accountGuard.js';
import { jsonErrorHandler, sendError } from './httpErrors.js';

function readGameId(req: Request): string {
    const { gameId } = req.params;

    return typeof gameId === 'string' ? gameId : '';
}

export function setupLeaderboardRoutes(
    app: Express,
    options: AccountsOptions,
    catalogue: Catalogue,
): void {
    const router = express.Router();
    router.use(cors({ origin: options.corsOrigin, methods: ['GET'] }));

    router.get(
        '/:gameId/leaderboard',
        withAccounts(options, async (req, res, db, secret) => {
            const session = await requireSession(options, db, secret, req, res);
            if (!session) {
                return;
            }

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
