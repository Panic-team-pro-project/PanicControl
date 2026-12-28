import { ApiErrorCodes, apiErrorMessages } from 'common/accounts';
import type { ApiErrorBody, ApiErrorCode } from 'common/accounts';
import type { NextFunction, Request, Response } from 'express';

export const statusByCode: Record<ApiErrorCode, number> = {
    [ApiErrorCodes.invalidPayload]: 400,
    [ApiErrorCodes.invalidNickname]: 400,
    [ApiErrorCodes.invalidPassword]: 400,
    [ApiErrorCodes.invalidAvatar]: 400,
    [ApiErrorCodes.nicknameTaken]: 409,
    [ApiErrorCodes.invalidCredentials]: 401,
    [ApiErrorCodes.unauthenticated]: 401,
    [ApiErrorCodes.wrongPassword]: 403,
    [ApiErrorCodes.notFound]: 404,
    [ApiErrorCodes.unknownGame]: 404,
    [ApiErrorCodes.tooManyRequests]: 429,
    [ApiErrorCodes.accountsUnavailable]: 503,
    [ApiErrorCodes.internalError]: 500,
};

export function sendError(res: Response, code: ApiErrorCode): void {
    const body: ApiErrorBody = { error: code, message: apiErrorMessages[code] };
    res.status(statusByCode[code]).json(body);
}

export function jsonErrorHandler(
    err: unknown,
    _req: Request,
    res: Response,
    next: NextFunction,
): void {
    if (res.headersSent) {
        next(err);
        return;
    }

    const status = (err as { status?: unknown } | null)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
        sendError(res, ApiErrorCodes.invalidPayload);
        return;
    }

    console.error(
        'Erreur inattendue sur les routes API :',
        err instanceof Error ? err.message : 'inconnue',
    );
    sendError(res, ApiErrorCodes.internalError);
}

export function notFoundHandler(_req: Request, res: Response): void {
    sendError(res, ApiErrorCodes.notFound);
}
