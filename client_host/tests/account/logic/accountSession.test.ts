import { describe, expect, it } from 'vitest';
import {
    accountSessionKey,
    clearAccountSession,
    loadAccountSession,
    saveAccountSession,
} from '../../../src/account/logic/accountSession';

function fakeStorage() {
    const data = new Map<string, string>();
    return {
        data,
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
        removeItem: (key: string) => void data.delete(key),
    };
}

const now = Date.parse('2030-01-01T00:00:00Z');
const future = '2030-01-02T00:00:00Z';

describe('account session storage', () => {
    it('saves then loads a session', () => {
        const storage = fakeStorage();
        saveAccountSession(storage, { token: 't', expiresAt: future });
        expect(loadAccountSession(storage, now)).toEqual({ token: 't', expiresAt: future });
    });

    it('clears the session', () => {
        const storage = fakeStorage();
        saveAccountSession(storage, { token: 't', expiresAt: future });
        clearAccountSession(storage);
        expect(loadAccountSession(storage, now)).toBeNull();
    });

    it('returns null and removes an expired session', () => {
        const storage = fakeStorage();
        saveAccountSession(storage, { token: 't', expiresAt: '2030-01-01T00:00:00Z' });
        expect(loadAccountSession(storage, now)).toBeNull();
        expect(storage.data.has(accountSessionKey)).toBe(false);
    });

    it('returns null for corrupted JSON and removes it', () => {
        const storage = fakeStorage();
        storage.data.set(accountSessionKey, '{nope');
        expect(loadAccountSession(storage, now)).toBeNull();
        expect(storage.data.has(accountSessionKey)).toBe(false);
    });

    it('returns null when fields are missing or invalid', () => {
        const storage = fakeStorage();
        for (const value of ['{"token":"t"}', '{"expiresAt":"x"}', '42', 'null']) {
            storage.data.set(accountSessionKey, value);
            expect(loadAccountSession(storage, now)).toBeNull();
        }
        storage.data.set(accountSessionKey, JSON.stringify({ token: 't', expiresAt: 'bad' }));
        expect(loadAccountSession(storage, now)).toBeNull();
    });

    it('never throws when the storage does', () => {
        const broken = {
            getItem: () => {
                throw new Error('denied');
            },
            setItem: () => {
                throw new Error('denied');
            },
            removeItem: () => {
                throw new Error('denied');
            },
        };
        expect(loadAccountSession(broken, now)).toBeNull();
        expect(() => saveAccountSession(broken, { token: 't', expiresAt: future })).not.toThrow();
        expect(() => clearAccountSession(broken)).not.toThrow();
    });
});
