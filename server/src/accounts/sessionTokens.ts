import { SignJWT, jwtVerify } from 'jose';
import type { SessionClaims } from './accounts.types.js';

const algorithm = 'HS256';

function toKey(secret: string): Uint8Array {
    return new TextEncoder().encode(secret);
}

export async function signSessionToken(
    secret: string,
    claims: SessionClaims,
    now: Date,
    ttlSeconds: number,
): Promise<{ token: string; expiresAt: Date }> {
    const issuedAt = Math.floor(now.getTime() / 1000);
    const expiresAtSeconds = issuedAt + ttlSeconds;
    const token = await new SignJWT({ ver: claims.ver })
        .setProtectedHeader({ alg: algorithm })
        .setSubject(claims.sub)
        .setIssuedAt(issuedAt)
        .setExpirationTime(expiresAtSeconds)
        .sign(toKey(secret));

    return { token, expiresAt: new Date(expiresAtSeconds * 1000) };
}

export async function verifySessionToken(
    secret: string,
    token: string,
    now: Date,
): Promise<SessionClaims | null> {
    try {
        const { payload } = await jwtVerify(token, toKey(secret), {
            algorithms: [algorithm],
            currentDate: now,
            requiredClaims: ['sub', 'exp'],
        });

        if (typeof payload.sub !== 'string' || !Number.isInteger(payload.ver)) {
            return null;
        }

        return { sub: payload.sub, ver: payload.ver as number };
    } catch {
        return null;
    }
}
