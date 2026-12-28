import { ApiErrorCodes } from 'common/accounts';
import cors from 'cors';
import express, { type Express, type RequestHandler, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
    loginAccount,
    logoutAccount,
    registerAccount,
    toMeResponse,
} from '../accounts/accountService.js';
import type { AccountsOptions, AuthResult } from '../accounts/accounts.types.js';
import { parseLogin, parseRegistration } from '../accounts/credentials.js';
import type { Catalogue } from '../games/catalogue.js';
import { requireSession, withAccounts } from './accountGuard.js';
import { jsonErrorHandler, sendError } from './httpErrors.js';
import { registerProfileRoutes } from './profileRoutes.js';

const authPath = '/api/auth';

function sendAuthResult(res: Response, result: AuthResult, successStatus: number): void {
    if (!result.ok) {
        sendError(res, result.code);
        return;
    }
    res.status(successStatus).json(result.response);
}

function createLimiter(options: AccountsOptions): RequestHandler {
    return rateLimit({
        windowMs: options.rateLimit.windowMs,
        limit: options.rateLimit.limit,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        handler: (_req, res) => sendError(res, ApiErrorCodes.tooManyRequests),
    });
}

export function setupAuthRoutes(
    app: Express,
    options: AccountsOptions,
    catalogue: Catalogue,
): void {
    const router = express.Router();
    const limiter = createLimiter(options);

    router.use(
        cors({
            origin: options.corsOrigin,
            allowedHeaders: ['Content-Type', 'Authorization'],
            methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
        }),
    );
    router.use(express.json({ limit: '1kb' }));

    router.post(
        '/register',
        limiter,
        withAccounts(options, async (req, res, db, secret) => {
            const parsed = parseRegistration(req.body);
            if (!parsed.ok) {
                sendError(res, parsed.code);
                return;
            }
            sendAuthResult(
                res,
                await registerAccount(options, db, secret, parsed.credentials),
                201,
            );
        }),
    );

    router.post(
        '/login',
        limiter,
        withAccounts(options, async (req, res, db, secret) => {
            const parsed = parseLogin(req.body);
            if (!parsed.ok) {
                sendError(res, parsed.code);
                return;
            }
            sendAuthResult(res, await loginAccount(options, db, secret, parsed.credentials), 200);
        }),
    );

    router.post(
        '/logout',
        withAccounts(options, async (req, res, db, secret) => {
            const session = await requireSession(options, db, secret, req, res);
            if (!session) {
                return;
            }
            await logoutAccount(options, db, session);
            res.status(204).end();
        }),
    );

    router.get(
        '/me',
        withAccounts(options, async (req, res, db, secret) => {
            const session = await requireSession(options, db, secret, req, res);
            if (!session) {
                return;
            }
            res.status(200).json(toMeResponse(session.user));
        }),
    );

    registerProfileRoutes(router, options, catalogue, limiter);

    router.use(jsonErrorHandler);
    app.use(authPath, router);
}
