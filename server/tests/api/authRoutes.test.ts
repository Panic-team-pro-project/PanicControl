import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { apiErrorMessages, ApiErrorCodes } from 'common/accounts';
import bcrypt from 'bcryptjs';
import { MongoClient, ObjectId, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeResponse } from 'common/accounts';
import { recordAchievement } from '../../src/accounts/achievements.js';
import type { AccountsOptions } from '../../src/accounts/accounts.types.js';
import { getDummyHash } from '../../src/accounts/accountService.js';
import { signSessionToken } from '../../src/accounts/sessionTokens.js';
import { createApp } from '../../src/api/routes.js';
import { Catalogue } from '../../src/games/catalogue.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';

const secret = 's'.repeat(32);
const password = 'abcdefg1';
let mongod: MongoMemoryServer;
let url: string;
const servers: http.Server[] = [];
const dbs: Db[] = [];

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-test`;
}, 120_000);

afterAll(async () => {
    await mongod.stop();
}, 60_000);

beforeEach(async () => {
    const client = new MongoClient(url);
    try {
        await client.db().dropDatabase();
    } finally {
        await client.close();
    }
});

afterEach(async () => {
    vi.restoreAllMocks();
    await Promise.all(
        servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    );
    await Promise.all(dbs.splice(0).map((db) => db.client.close()));
});

async function connect(): Promise<Db> {
    const db = await connectDatabase(url);
    if (!db) {
        throw new Error('connectDatabase returned null');
    }
    dbs.push(db);

    return db;
}

async function start(overrides: Partial<AccountsOptions> = {}, db?: Db | null): Promise<string> {
    const database = db === undefined ? await connect() : db;
    const app = createApp({
        catalogue: new Catalogue([]),
        sdkBundlePath: 'unused',
        accounts: {
            getDb: () => database,
            jwtSecret: secret,
            bcryptCost: 4,
            sessionTtlSeconds: 3600,
            rateLimit: { windowMs: 60_000, limit: 100 },
            corsOrigin: '*',
            ...overrides,
        },
    });
    const server = http.createServer(app);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth`;
}

function post(base: string, route: string, body: unknown, token?: string): Promise<Response> {
    return fetch(`${base}${route}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
}

function me(base: string, authorization?: string): Promise<Response> {
    return fetch(`${base}/me`, authorization ? { headers: { Authorization: authorization } } : {});
}

async function register(base: string, nickname = 'Luigi'): Promise<{ token: string }> {
    const res = await post(base, '/register', { nickname, password });
    expect(res.status).toBe(201);

    return (await res.json()) as { token: string };
}

async function expectError(res: Response, status: number, code: keyof typeof ApiErrorCodes) {
    const value = ApiErrorCodes[code];

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: value, message: apiErrorMessages[value] });
}

describe('POST /register', () => {
    it('creates the account, returns a session and stores only a hash', async () => {
        const db = await connect();
        const base = await start({}, db);
        const res = await post(base, '/register', {
            nickname: ' Luigi ',
            password,
            email: 'a@b.c',
        });
        const text = await res.text();
        const body = JSON.parse(text) as {
            token: string;
            expiresAt: string;
            user: { id: string; nickname: string };
        };

        expect(res.status).toBe(201);
        expect(body.user.nickname).toBe('Luigi');
        expect(Number.isNaN(Date.parse(body.expiresAt))).toBe(false);
        expect(text).not.toMatch(/password/i);

        const doc = await db.collection(usersCollectionName).findOne({ nickname: 'Luigi' });
        expect(doc?.passwordHash).toMatch(/^\$2/);
        expect(JSON.stringify(doc)).not.toContain(password);
        expect(doc).not.toHaveProperty('email');
        expect(doc?.sessionVersion).toBe(0);

        const profile = await me(base, `Bearer ${body.token}`);
        expect(profile.status).toBe(200);
        const profileBody = (await profile.json()) as { user: Record<string, string> };
        expect(profileBody.user).toMatchObject({ id: body.user.id, nickname: 'Luigi' });
        expect(Number.isNaN(Date.parse(profileBody.user.createdAt ?? ''))).toBe(false);
    });

    it('refuses a nickname already taken in another case', async () => {
        const base = await start();
        await register(base, 'Luigi');

        await expectError(
            await post(base, '/register', { nickname: 'LUIGI', password }),
            409,
            'nicknameTaken',
        );
    });

    it('refuses invalid nicknames, passwords and bodies', async () => {
        const base = await start();

        await expectError(
            await post(base, '/register', { nickname: 'HiTLeR', password }),
            400,
            'invalidNickname',
        );
        await expectError(
            await post(base, '/register', { nickname: 'Luigi', password: 'short1' }),
            400,
            'invalidPassword',
        );
        await expectError(await post(base, '/register', '{not json'), 400, 'invalidPayload');
        await expectError(await post(base, '/register', []), 400, 'invalidPayload');
        await expectError(
            await post(base, '/register', { nickname: 'Luigi', password: 'a1'.repeat(600) }),
            400,
            'invalidPayload',
        );
    });
});

describe('POST /login', () => {
    it('logs in, case-insensitively on the nickname', async () => {
        const base = await start();
        await register(base);
        const res = await post(base, '/login', { nickname: 'lUIGI', password });
        const body = (await res.json()) as { token: string; user: { nickname: string } };

        expect(res.status).toBe(200);
        expect(body.user.nickname).toBe('Luigi');
        expect((await me(base, `bearer ${body.token}`)).status).toBe(200);
    });

    it('answers the same error for a wrong password and an unknown nickname', async () => {
        const base = await start();
        await register(base);
        const wrong = await post(base, '/login', { nickname: 'Luigi', password: 'wrongpass1' });
        const unknown = await post(base, '/login', { nickname: 'Nobody', password });

        expect(wrong.status).toBe(401);
        expect(unknown.status).toBe(401);
        const wrongBody = await wrong.json();
        expect(wrongBody).toEqual(await unknown.json());
        expect(wrongBody).toEqual({
            error: ApiErrorCodes.invalidCredentials,
            message: apiErrorMessages.INVALID_CREDENTIALS,
        });
    });

    it('refuses a missing field', async () => {
        const base = await start();

        await expectError(await post(base, '/login', { nickname: 'Luigi' }), 400, 'invalidPayload');
    });

    it('rate limits per IP', async () => {
        const base = await start({ rateLimit: { windowMs: 60_000, limit: 2 } });
        const credentials = { nickname: 'Luigi', password };

        expect((await post(base, '/login', credentials)).status).toBe(401);
        expect((await post(base, '/login', credentials)).status).toBe(401);
        await expectError(await post(base, '/login', credentials), 429, 'tooManyRequests');
    });
});

describe('POST /logout and GET /me', () => {
    it('invalidates every earlier token on logout', async () => {
        const base = await start();
        const { token } = await register(base);

        expect((await post(base, '/logout', {}, token)).status).toBe(204);
        await expectError(await me(base, `Bearer ${token}`), 401, 'unauthenticated');
        await expectError(await post(base, '/logout', {}, token), 401, 'unauthenticated');
    });

    it('returns the unlocked achievements with ISO dates, empty for a new account', async () => {
        const base = await start();
        const { token } = await register(base);
        const headers = `Bearer ${token}`;
        const fresh = (await (await me(base, headers)).json()) as MeResponse;
        expect(fresh.user.achievements).toEqual([]);

        const db = await connect();
        await recordAchievement(
            db,
            fresh.user.id,
            'party',
            'first-win',
            new Date('2026-01-01T10:00:00Z'),
        );

        const profile = (await (await me(base, headers)).json()) as MeResponse;
        expect(profile.user.achievements).toEqual([
            { gameId: 'party', achievementId: 'first-win', unlockedAt: '2026-01-01T10:00:00.000Z' },
        ]);
    });

    it('refuses requests without a valid token', async () => {
        const base = await start();
        const { token } = await register(base);
        const other = await start({ jwtSecret: 't'.repeat(32) }, await connect());
        const forged = await (await post(other, '/login', { nickname: 'Luigi', password })).json();

        await expectError(await post(base, '/logout', {}), 401, 'unauthenticated');
        await expectError(await me(base), 401, 'unauthenticated');
        await expectError(await me(base, token), 401, 'unauthenticated');
        await expectError(await me(base, 'Basic abc'), 401, 'unauthenticated');
        await expectError(
            await me(base, `Bearer ${(forged as { token: string }).token}`),
            401,
            'unauthenticated',
        );
    });

    it('refuses an expired token', async () => {
        let current = new Date('2026-12-15T10:00:00Z');
        const base = await start({ now: () => current });
        const { token } = await register(base);

        current = new Date('2026-12-15T11:00:01Z');
        await expectError(await me(base, `Bearer ${token}`), 401, 'unauthenticated');
    });
});

describe('GET /me with signed but unusable tokens', () => {
    it('answers 401 for a bad subject or a deleted user', async () => {
        const db = await connect();
        const base = await start({}, db);
        const { token } = await register(base);
        const profile = (await (await me(base, `Bearer ${token}`)).json()) as {
            user: { id: string };
        };
        await db.collection(usersCollectionName).deleteOne({ _id: new ObjectId(profile.user.id) });

        for (const sub of ['abc', 'z'.repeat(24), profile.user.id]) {
            const signed = await signSessionToken(secret, { sub, ver: 0 }, new Date(), 3600);

            await expectError(await me(base, `Bearer ${signed.token}`), 401, 'unauthenticated');
        }
    });
});

describe('outside /api/auth', () => {
    it('is unaffected by the auth router', async () => {
        const base = await start();
        const root = base.replace('/api/auth', '');
        const res = await fetch(`${root}/`, { headers: { Origin: 'http://localhost:5173' } });
        const missing = await fetch(`${root}/games/none/x`, {
            headers: { Origin: 'http://localhost:5173' },
        });

        expect(res.status).toBe(200);
        expect(await res.json()).not.toHaveProperty('error');
        expect(res.headers.get('access-control-allow-origin')).toBeNull();
        expect(missing.status).toBe(404);
        // Game file routes set their own `Access-Control-Allow-Origin: *` (gameFiles.ts), so only
        // the body is checked here: the auth error handler must not answer outside /api/auth
        expect(await missing.text()).not.toContain('"error"');
    });
});

describe('dummy hash', () => {
    it('uses the configured bcrypt cost', async () => {
        expect(bcrypt.getRounds(await getDummyHash(5))).toBe(5);
    });
});

describe('accounts disabled', () => {
    it('answers 503 without a database', async () => {
        const base = await start({}, null);

        await expectError(
            await post(base, '/register', { nickname: 'Luigi', password }),
            503,
            'accountsUnavailable',
        );
        await expectError(await me(base, 'Bearer x'), 503, 'accountsUnavailable');
    });

    it('answers 503 without a JWT secret', async () => {
        const base = await start({ jwtSecret: null });

        await expectError(
            await post(base, '/login', { nickname: 'a', password }),
            503,
            'accountsUnavailable',
        );
        await expectError(await post(base, '/logout', {}), 503, 'accountsUnavailable');
    });
});

describe('CORS', () => {
    it('allows the Authorization header in preflight requests', async () => {
        const base = await start();
        const res = await fetch(`${base}/login`, {
            method: 'OPTIONS',
            headers: {
                Origin: 'http://localhost:5173',
                'Access-Control-Request-Method': 'POST',
                'Access-Control-Request-Headers': 'authorization,content-type',
            },
        });

        expect(res.status).toBeLessThan(300);
        expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain(
            'authorization',
        );
    });
});
