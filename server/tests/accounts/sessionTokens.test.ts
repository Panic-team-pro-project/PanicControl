import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { signSessionToken, verifySessionToken } from '../../src/accounts/sessionTokens.js';

const secret = 's'.repeat(32);
const now = new Date('2026-12-15T10:00:00Z');
const ttl = 3600;

async function sign(): Promise<string> {
    return (await signSessionToken(secret, { sub: 'abc', ver: 3 }, now, ttl)).token;
}

describe('session tokens', () => {
    it('verifies a signed token and reports its expiry', async () => {
        const { token, expiresAt } = await signSessionToken(
            secret,
            { sub: 'abc', ver: 3 },
            now,
            ttl,
        );

        expect(expiresAt.getTime()).toBe(now.getTime() + ttl * 1000);
        expect(await verifySessionToken(secret, token, now)).toEqual({ sub: 'abc', ver: 3 });
    });

    it('rejects an expired token', async () => {
        const later = new Date(now.getTime() + (ttl + 1) * 1000);

        expect(await verifySessionToken(secret, await sign(), later)).toBeNull();
    });

    it('rejects a token signed with another secret', async () => {
        expect(await verifySessionToken('t'.repeat(32), await sign(), now)).toBeNull();
    });

    it('rejects a tampered payload', async () => {
        const [header, , signature] = (await sign()).split('.');
        const payload = Buffer.from(
            JSON.stringify({ sub: 'other', ver: 3, iat: 1, exp: 9999999999 }),
        ).toString('base64url');

        expect(
            await verifySessionToken(secret, `${header}.${payload}.${signature}`, now),
        ).toBeNull();
    });

    it('rejects an unsigned token', async () => {
        const encode = (value: object): string =>
            Buffer.from(JSON.stringify(value)).toString('base64url');
        const token = `${encode({ alg: 'none' })}.${encode({ sub: 'abc', ver: 3, exp: 9999999999 })}.`;

        expect(await verifySessionToken(secret, token, now)).toBeNull();
    });

    it('rejects a token signed with another algorithm', async () => {
        const token = await new SignJWT({ ver: 3 })
            .setProtectedHeader({ alg: 'HS512' })
            .setSubject('abc')
            .setExpirationTime(Math.floor(now.getTime() / 1000) + ttl)
            .sign(new TextEncoder().encode(secret));

        expect(await verifySessionToken(secret, token, now)).toBeNull();
    });

    it('rejects garbage', async () => {
        for (const token of ['', 'garbage', 'a.b.c']) {
            expect(await verifySessionToken(secret, token, now)).toBeNull();
        }
    });
});
