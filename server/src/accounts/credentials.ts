import { ApiErrorCodes } from 'common/accounts';
import { isPlainObject } from 'common/validation';
import { validatePlayerName } from '../moderation/pseudoFilter.js';
import type { CredentialsResult } from './accounts.types.js';

const minPasswordLength = 8;
const maxPasswordBytes = 72;

export function isCheckablePassword(password: unknown): password is string {
    return (
        typeof password === 'string' &&
        password !== '' &&
        Buffer.byteLength(password, 'utf8') <= maxPasswordBytes
    );
}

function isValidPassword(password: string): boolean {
    return (
        password.length >= minPasswordLength &&
        isCheckablePassword(password) &&
        /\p{L}/u.test(password) &&
        /\p{Nd}/u.test(password)
    );
}

export function parseRegistration(body: unknown): CredentialsResult {
    if (!isPlainObject(body)) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    const { nickname, password } = body;
    if (typeof nickname !== 'string' || !validatePlayerName(nickname)) {
        return { ok: false, code: ApiErrorCodes.invalidNickname };
    }
    if (typeof password !== 'string' || !isValidPassword(password)) {
        return { ok: false, code: ApiErrorCodes.invalidPassword };
    }

    return { ok: true, credentials: { nickname: nickname.trim(), password } };
}

export function parseLogin(body: unknown): CredentialsResult {
    if (!isPlainObject(body)) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    const { nickname, password } = body;
    if (typeof nickname !== 'string' || nickname.trim() === '' || !isCheckablePassword(password)) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    return { ok: true, credentials: { nickname: nickname.trim(), password } };
}
