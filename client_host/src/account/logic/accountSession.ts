import type { AccountSession } from '../account.types';

export const accountSessionKey = 'account_session';

type SessionStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function clearAccountSession(storage: SessionStorage): void {
    try {
        storage.removeItem(accountSessionKey);
    } catch {
        // Storage can be unavailable (private mode): the session just is not kept.
    }
}

export function saveAccountSession(storage: SessionStorage, session: AccountSession): void {
    try {
        storage.setItem(accountSessionKey, JSON.stringify(session));
    } catch {
        // Storage can be unavailable or full: the session just is not kept.
    }
}

function parseSession(raw: string): AccountSession | null {
    try {
        const value: unknown = JSON.parse(raw);
        if (typeof value !== 'object' || value === null) {
            return null;
        }

        const { token, expiresAt } = value as { token?: unknown; expiresAt?: unknown };
        if (typeof token !== 'string' || token === '' || typeof expiresAt !== 'string') {
            return null;
        }

        return { token, expiresAt };
    } catch {
        return null;
    }
}

export function loadAccountSession(storage: SessionStorage, now: number): AccountSession | null {
    let raw: string | null;
    try {
        raw = storage.getItem(accountSessionKey);
    } catch {
        return null;
    }
    if (raw === null) {
        return null;
    }

    const session = parseSession(raw);
    const expiry = session === null ? Number.NaN : Date.parse(session.expiresAt);
    if (session === null || Number.isNaN(expiry) || expiry <= now) {
        clearAccountSession(storage);
        return null;
    }

    return session;
}
