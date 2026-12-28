import { ApiErrorCodes } from 'common/accounts';
import type { Request, RequestHandler, Response, Router } from 'express';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import { parseAccountDeletion, parseProfileUpdate } from '../accounts/profilePayloads.js';
import {
    addFavorite,
    deleteAccount,
    removeFavorite,
    setAvatar,
    type ProfileUpdateResult,
} from '../accounts/profileService.js';
import type { Catalogue } from '../games/catalogue.js';
import { requireSession, withAccounts } from './accountGuard.js';
import { sendError } from './httpErrors.js';

function sendProfile(res: Response, result: ProfileUpdateResult): void {
    if (!result.ok) {
        sendError(res, ApiErrorCodes.unauthenticated);
        return;
    }
    res.status(200).json(result.response);
}

function readGameId(req: Request): string {
    const { gameId } = req.params;

    return typeof gameId === 'string' ? gameId : '';
}

export function registerProfileRoutes(
    router: Router,
    options: AccountsOptions,
    catalogue: Catalogue,
    limiter: RequestHandler,
): void {
    router.patch(
        '/me',
        withAccounts(options, async (req, res, db, secret) => {
            const session = await requireSession(options, db, secret, req, res);
            if (!session) {
                return;
            }

            const parsed = parseProfileUpdate(req.body);
            if (!parsed.ok) {
                sendError(res, parsed.code);
                return;
            }
            sendProfile(res, await setAvatar(options, db, session.user, parsed.value));
        }),
    );

    router.put(
        '/me/favorites/:gameId',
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
            sendProfile(res, await addFavorite(options, db, session.user, gameId));
        }),
    );

    router.delete(
        '/me/favorites/:gameId',
        withAccounts(options, async (req, res, db, secret) => {
            const session = await requireSession(options, db, secret, req, res);
            if (!session) {
                return;
            }
            sendProfile(res, await removeFavorite(options, db, session.user, readGameId(req)));
        }),
    );

    router.delete(
        '/me',
        limiter,
        withAccounts(options, async (req, res, db, secret) => {
            const session = await requireSession(options, db, secret, req, res);
            if (!session) {
                return;
            }

            const parsed = parseAccountDeletion(req.body);
            if (!parsed.ok) {
                sendError(res, parsed.code);
                return;
            }

            const result = await deleteAccount(db, session.user, parsed.value.password);
            if (!result.ok) {
                sendError(res, result.code);
                return;
            }
            res.status(204).end();
        }),
    );
}
