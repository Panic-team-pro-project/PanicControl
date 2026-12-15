import { AccountErrorCodes } from 'common/accounts';
import { validatePlayerName } from '../moderation/pseudoFilter.js';
import type { CredentialsResult } from './accounts.types.js';

const minPasswordLength = 8;
const maxPasswordBytes = 72;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidPassword(password: string): boolean {
    return (
        password.length >= minPasswordLength &&
        Buffer.byteLength(password, 'utf8') <= maxPasswordBytes &&
        /\p{L}/u.test(password) &&
        /\p{Nd}/u.test(password)
    );
}

export function parseRegistration(body: unknown): CredentialsResult {
    if (!isPlainObject(body)) {
        return { ok: false, code: AccountErrorCodes.invalidPayload };
    }

    const { nickname, password } = body;
    if (typeof nickname !== 'string' || !validatePlayerName(nickname)) {
        return { ok: false, code: AccountErrorCodes.invalidNickname };
    }
    if (typeof password !== 'string' || !isValidPassword(password)) {
        return { ok: false, code: AccountErrorCodes.invalidPassword };
    }

    return { ok: true, credentials: { nickname: nickname.trim(), password } };
}

export function parseLogin(body: unknown): CredentialsResult {
    if (!isPlainObject(body)) {
        return { ok: false, code: AccountErrorCodes.invalidPayload };
    }

    const { nickname, password } = body;
    if (
        typeof nickname !== 'string' ||
        typeof password !== 'string' ||
        nickname.trim() === '' ||
        password === '' ||
        Buffer.byteLength(password, 'utf8') > maxPasswordBytes
    ) {
        return { ok: false, code: AccountErrorCodes.invalidPayload };
    }

    return { ok: true, credentials: { nickname: nickname.trim(), password } };
}
