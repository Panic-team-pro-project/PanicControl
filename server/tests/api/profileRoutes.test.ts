import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiErrorCodes, apiErrorMessages } from 'common/accounts';
import type { MeResponse } from 'common/accounts';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/api/routes.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';
import { loadCatalogue } from '../../src/games/catalogueLoader.js';

const secret = 's'.repeat(32);
const password = 'abcdefg1';
const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/games');
let mongod: MongoMemoryServer;
let url: string;
const servers: http.Server[] = [];
const dbs: Db[] = [];

beforeAll(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-test`;
}, 120_000);

afterAll(async () => {
    vi.restoreAllMocks();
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
    await Promise.all(
        servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    );
    await Promise.all(dbs.splice(0).map((db) => db.client.close()));
});

async function start(db?: Db | null): Promise<string> {
    let database = db;
    if (database === undefined) {
        database = await connectDatabase(url);
        if (database) {
            dbs.push(database);
        }
    }
    const resolved = database ?? null;
    const app = createApp({
        catalogue: await loadCatalogue(fixtures),
        sdkBundlePath: 'unused',
        accounts: {
            getDb: () => resolved,
            jwtSecret: secret,
            bcryptCost: 4,
            sessionTtlSeconds: 3600,
            rateLimit: { windowMs: 60_000, limit: 100 },
            corsOrigin: '*',
        },
    });
    const server = http.createServer(app);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/auth`;
}

function call(
    base: string,
    method: string,
    route: string,
    options: { token?: string; body?: unknown } = {},
): Promise<Response> {
    return fetch(`${base}${route}`, {
        method,
        headers: {
            ...(options.body === undefined ? {} : { 'Content-Type': 'application/json' }),
            ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
        },
        ...(options.body === undefined
            ? {}
            : {
                  body:
                      typeof options.body === 'string'
                          ? options.body
                          : JSON.stringify(options.body),
              }),
    });
}

async function register(base: string, nickname = 'Luigi'): Promise<string> {
    const res = await call(base, 'POST', '/register', { body: { nickname, password } });
    expect(res.status).toBe(201);

    return ((await res.json()) as { token: string }).token;
}

async function getMe(base: string, token: string): Promise<MeResponse['user']> {
    const res = await call(base, 'GET', '/me', { token });
    expect(res.status).toBe(200);

    return ((await res.json()) as MeResponse).user;
}

async function expectError(res: Response, status: number, code: keyof typeof ApiErrorCodes) {
    const value = ApiErrorCodes[code];

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: value, message: apiErrorMessages[value] });
}

describe('GET /me profile fields', () => {
    it('returns a null avatar and no favourites for a new account', async () => {
        const base = await start();
        const token = await register(base);
        const user = await getMe(base, token);

        expect(user.avatar).toBeNull();
        expect(user.favoriteGames).toEqual([]);
        expect(user.history).toEqual([]);
        expect(user.stats).toEqual([]);
    });

    it('returns the recorded history and stats with ISO dates', async () => {
        const db = await connectDatabase(url);
        if (!db) {
            throw new Error('connectDatabase returned null');
        }
        dbs.push(db);
        const base = await start(db);
        const token = await register(base);
        const endedAt = new Date('2026-01-02T03:04:05.000Z');
        await db.collection(usersCollectionName).updateOne(
            { nickname: 'Luigi' },
            {
                $set: {
                    history: [
                        { gameId: 'party', endedAt, won: true, score: 9 },
                        { gameId: 'duo', endedAt, won: false },
                    ],
                    stats: [
                        {
                            gameId: 'party',
                            played: 2,
                            wins: 1,
                            bestScore: 9,
                            lastPlayedAt: endedAt,
                        },
                        { gameId: 'duo', played: 1, wins: 0, lastPlayedAt: endedAt },
                    ],
                },
            },
        );

        const user = await getMe(base, token);

        expect(user.history).toEqual([
            { gameId: 'party', endedAt: endedAt.toISOString(), won: true, score: 9 },
            { gameId: 'duo', endedAt: endedAt.toISOString(), won: false },
        ]);
        expect(user.stats).toEqual([
            {
                gameId: 'party',
                played: 2,
                wins: 1,
                bestScore: 9,
                lastPlayedAt: endedAt.toISOString(),
            },
            { gameId: 'duo', played: 1, wins: 0, lastPlayedAt: endedAt.toISOString() },
        ]);
    });
});

describe('PATCH /me', () => {
    it('sets a preset avatar, then clears it with null', async () => {
        const base = await start();
        const token = await register(base);

        const res = await call(base, 'PATCH', '/me', { token, body: { avatar: 'avatar-03' } });
        expect(res.status).toBe(200);
        expect(((await res.json()) as MeResponse).user.avatar).toBe('avatar-03');
        expect((await getMe(base, token)).avatar).toBe('avatar-03');

        const cleared = await call(base, 'PATCH', '/me', { token, body: { avatar: null } });
        expect(cleared.status).toBe(200);
        expect(((await cleared.json()) as MeResponse).user.avatar).toBeNull();
    });

    it('rejects an avatar that is not a preset', async () => {
        const base = await start();
        const token = await register(base);

        await expectError(
            await call(base, 'PATCH', '/me', { token, body: { avatar: 'avatar-99' } }),
            400,
            'invalidAvatar',
        );
    });

    it.each([
        ['missing key', {}],
        ['extra key', { avatar: 'avatar-01', nickname: 'x' }],
        ['wrong type', { avatar: 1 }],
        ['array body', []],
        ['non-object body', '"avatar-01"'],
    ])('rejects a bad payload (%s)', async (_name, body) => {
        const base = await start();
        const token = await register(base);

        await expectError(await call(base, 'PATCH', '/me', { token, body }), 400, 'invalidPayload');
    });
});

describe('favourites', () => {
    it('adds a catalogue game once and removes it', async () => {
        const base = await start();
        const token = await register(base);

        const first = await call(base, 'PUT', '/me/favorites/alpha-game', { token });
        const second = await call(base, 'PUT', '/me/favorites/alpha-game', { token });
        expect(first.status).toBe(200);
        expect(second.status).toBe(200);
        expect(((await second.json()) as MeResponse).user.favoriteGames).toEqual(['alpha-game']);

        const removed = await call(base, 'DELETE', '/me/favorites/alpha-game', { token });
        expect(removed.status).toBe(200);
        expect(((await removed.json()) as MeResponse).user.favoriteGames).toEqual([]);
    });

    it('refuses a game that is not in the catalogue', async () => {
        const base = await start();
        const token = await register(base);

        await expectError(
            await call(base, 'PUT', '/me/favorites/nope', { token }),
            404,
            'unknownGame',
        );
    });

    it('accepts removing a game that is no longer in the catalogue', async () => {
        const base = await start();
        const token = await register(base);

        const res = await call(base, 'DELETE', '/me/favorites/nope', { token });

        expect(res.status).toBe(200);
    });
});

describe('DELETE /me', () => {
    it('requires a password payload', async () => {
        const base = await start();
        const token = await register(base);

        await expectError(await call(base, 'DELETE', '/me', { token }), 400, 'invalidPayload');
        await expectError(
            await call(base, 'DELETE', '/me', { token, body: { password, extra: 1 } }),
            400,
            'invalidPayload',
        );
    });

    it('keeps the account when the password is wrong', async () => {
        const base = await start();
        const token = await register(base);

        await expectError(
            await call(base, 'DELETE', '/me', { token, body: { password: 'wrongpass1' } }),
            403,
            'wrongPassword',
        );
        const login = await call(base, 'POST', '/login', {
            body: { nickname: 'Luigi', password },
        });
        expect(login.status).toBe(200);
    });

    it('deletes the account and invalidates its token', async () => {
        const base = await start();
        const token = await register(base);

        const res = await call(base, 'DELETE', '/me', { token, body: { password } });
        expect(res.status).toBe(204);
        expect(await res.text()).toBe('');

        await expectError(await call(base, 'GET', '/me', { token }), 401, 'unauthenticated');
        await expectError(
            await call(base, 'POST', '/login', { body: { nickname: 'Luigi', password } }),
            401,
            'invalidCredentials',
        );
        const again = await call(base, 'POST', '/register', {
            body: { nickname: 'Luigi', password },
        });
        expect(again.status).toBe(201);
    });
});

describe('authentication and availability', () => {
    const routes: [string, string, unknown][] = [
        ['PATCH', '/me', { avatar: null }],
        ['PUT', '/me/favorites/alpha-game', undefined],
        ['DELETE', '/me/favorites/alpha-game', undefined],
        ['DELETE', '/me', { password }],
    ];

    it.each(routes)('%s %s answers 401 without a token', async (method, route, body) => {
        const base = await start();

        await expectError(await call(base, method, route, { body }), 401, 'unauthenticated');
    });

    it.each(routes)('%s %s answers 401 with a revoked token', async (method, route, body) => {
        const base = await start();
        const token = await register(base);
        await call(base, 'POST', '/logout', { token });

        await expectError(await call(base, method, route, { token, body }), 401, 'unauthenticated');
    });

    it.each(routes)('%s %s answers 503 without a database', async (method, route, body) => {
        const base = await start(null);

        await expectError(
            await call(base, method, route, { token: 'x', body }),
            503,
            'accountsUnavailable',
        );
    });
});

describe('CORS', () => {
    it.each(['PATCH', 'DELETE', 'PUT'])('allows a %s preflight with Authorization', async (m) => {
        const base = await start();

        const res = await fetch(`${base}/me`, {
            method: 'OPTIONS',
            headers: {
                Origin: 'http://example.test',
                'Access-Control-Request-Method': m,
                'Access-Control-Request-Headers': 'authorization,content-type',
            },
        });

        expect(res.status).toBe(204);
        expect(res.headers.get('access-control-allow-methods')).toContain(m);
        expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain(
            'authorization',
        );
    });
});
