import { ApiErrorCodes } from 'common/accounts';
import type { Request, RequestHandler, Response } from 'express';
import type { Db } from 'mongodb';
import { authenticate } from '../accounts/accountService.js';
import type { AccountsOptions, Session } from '../accounts/accounts.types.js';
import { sendError } from './httpErrors.js';

export type AccountHandler = (req: Request, res: Response, db: Db, secret: string) => Promise<void>;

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

export async function requireSession(
    options: AccountsOptions,
    db: Db,
    secret: string,
    req: Request,
    res: Response,
): Promise<Session | null> {
    const session = await authenticate(options, db, secret, req.headers.authorization);
    if (!session) {
        sendError(res, ApiErrorCodes.unauthenticated);
        return null;
    }

    return session;
}
