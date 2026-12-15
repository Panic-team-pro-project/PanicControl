import { AccountErrorCodes, accountErrorMessages } from 'common/accounts';
import type { AccountErrorBody, AccountErrorCode } from 'common/accounts';
import cors from 'cors';
import express, {
    type Express,
    type NextFunction,
    type Request,
    type RequestHandler,
    type Response,
} from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Db } from 'mongodb';
import {
    authenticate,
    loginAccount,
    logoutAccount,
    registerAccount,
    toMeResponse,
} from '../accounts/accountService.js';
import type { AccountsOptions, AuthResult } from '../accounts/accounts.types.js';
import { parseLogin, parseRegistration } from '../accounts/credentials.js';

const authPath = '/api/auth';

const statusByCode: Record<AccountErrorCode, number> = {
    [AccountErrorCodes.invalidPayload]: 400,
    [AccountErrorCodes.invalidNickname]: 400,
    [AccountErrorCodes.invalidPassword]: 400,
    [AccountErrorCodes.nicknameTaken]: 409,
    [AccountErrorCodes.invalidCredentials]: 401,
    [AccountErrorCodes.unauthenticated]: 401,
    [AccountErrorCodes.tooManyRequests]: 429,
    [AccountErrorCodes.accountsUnavailable]: 503,
    [AccountErrorCodes.internalError]: 500,
};

function sendError(res: Response, code: AccountErrorCode): void {
    const body: AccountErrorBody = { error: code, message: accountErrorMessages[code] };
    res.status(statusByCode[code]).json(body);
}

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
        handler: (_req, res) => sendError(res, AccountErrorCodes.tooManyRequests),
    });
}

type AccountHandler = (req: Request, res: Response, db: Db, secret: string) => Promise<void>;

function withAccounts(options: AccountsOptions, handler: AccountHandler): RequestHandler {
    return (req, res, next) => {
        const db = options.getDb();
        if (!db || !options.jwtSecret) {
            sendError(res, AccountErrorCodes.accountsUnavailable);
            return;
        }
        handler(req, res, db, options.jwtSecret).catch(next);
    };
}

function authErrorHandler(err: unknown, _req: Request, res: Response, next: NextFunction): void {
    if (res.headersSent) {
        next(err);
        return;
    }

    const status = (err as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
        sendError(res, AccountErrorCodes.invalidPayload);
        return;
    }

    console.error(
        'Erreur inattendue sur les routes de comptes :',
        err instanceof Error ? err.message : 'inconnue',
    );
    sendError(res, AccountErrorCodes.internalError);
}

export function setupAuthRoutes(app: Express, options: AccountsOptions): void {
    const router = express.Router();
    const limiter = createLimiter(options);

    router.use(
        cors({
            origin: options.corsOrigin,
            allowedHeaders: ['Content-Type', 'Authorization'],
            methods: ['GET', 'POST'],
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
            const session = await authenticate(options, db, secret, req.headers.authorization);
            if (!session) {
                sendError(res, AccountErrorCodes.unauthenticated);
                return;
            }
            await logoutAccount(options, db, session);
            res.status(204).end();
        }),
    );

    router.get(
        '/me',
        withAccounts(options, async (req, res, db, secret) => {
            const session = await authenticate(options, db, secret, req.headers.authorization);
            if (!session) {
                sendError(res, AccountErrorCodes.unauthenticated);
                return;
            }
            res.status(200).json(toMeResponse(session.user));
        }),
    );

    router.use(authErrorHandler);
    app.use(authPath, router);
}
