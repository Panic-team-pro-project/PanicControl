import { ApiErrorCodes } from 'common/accounts';
import type { Request, RequestHandler, Response } from 'express';
import type { Db } from 'mongodb';
import { authenticate } from '../accounts/accountService.js';
import type { AccountsOptions, Session } from '../accounts/accounts.types.js';
import { sendError } from './httpErrors.js';

type AccountHandler = (req: Request, res: Response, db: Db, secret: string) => Promise<void>;

type SessionHandler = (req: Request, res: Response, db: Db, session: Session) => Promise<void>;

export function withAccounts(options: AccountsOptions, handler: AccountHandler): RequestHandler {
    return (req, res, next) => {
        const db = options.getDb();
        if (!db || !options.jwtSecret) {
            sendError(res, ApiErrorCodes.accountsUnavailable);
            return;
        }
        handler(req, res, db, options.jwtSecret).catch(next);
    };
}

export function withSession(options: AccountsOptions, handler: SessionHandler): RequestHandler {
    return withAccounts(options, async (req, res, db, secret) => {
        const session = await authenticate(options, db, secret, req.headers.authorization);
        if (!session) {
            sendError(res, ApiErrorCodes.unauthenticated);
            return;
        }
        await handler(req, res, db, session);
    });
}

export function readGameId(req: Request): string {
    const { gameId } = req.params;

    return typeof gameId === 'string' ? gameId : '';
}
