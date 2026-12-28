import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiErrorCodes, apiErrorMessages } from 'common/accounts';
import type { LeaderboardResponse } from 'common/leaderboard';
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { recordMatchResults } from '../../src/accounts/matchResults.js';
import { signSessionToken } from '../../src/accounts/sessionTokens.js';
import { createApp } from '../../src/api/routes.js';
import { connectDatabase } from '../../src/database/database.js';
import { loadCatalogue } from '../../src/games/catalogueLoader.js';

const secret = 's'.repeat(32);
const password = 'abcdefg1';
const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/games');
let mongod: MongoMemoryServer;
let url: string;
const servers: http.Server[] = [];
const dbs: Db[] = [];

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-leaderboard-routes-test`;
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
    await Promise.all(
        servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    );
    await Promise.all(dbs.splice(0).map((db) => db.client.close()));
});

async function start(withDb = true): Promise<{ base: string; db: Db | null }> {
    const db = withDb ? await connectDatabase(url) : null;
    if (db) {
        dbs.push(db);
    }
    const app = createApp({
        catalogue: await loadCatalogue(fixtures),
        sdkBundlePath: 'unused',
        accounts: {
            getDb: () => db,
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

    return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, db };
}

async function register(base: string, nickname = 'Luigi'): Promise<{ token: string; id: string }> {
    const res = await fetch(`${base}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname, password }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { token: string; user: { id: string } };

    return { token: body.token, id: body.user.id };
}

function get(base: string, route: string, token?: string): Promise<Response> {
    return fetch(`${base}${route}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
}

async function expectError(res: Response, status: number, code: keyof typeof ApiErrorCodes) {
    const value = ApiErrorCodes[code];

    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: value, message: apiErrorMessages[value] });
}

describe('GET /api/games/:gameId/leaderboard', () => {
    it('answers 200 with the entries and the caller row', async () => {
        const { base, db } = await start();
        const { token, id } = await register(base);
        await recordMatchResults(
            db as Db,
            'alpha-game',
            [{ userId: id, won: true, score: 8 }],
            new Date(),
        );

        const res = await get(base, '/api/games/alpha-game/leaderboard', token);

        expect(res.status).toBe(200);
        const body = (await res.json()) as LeaderboardResponse;
        const row = {
            rank: 1,
            nickname: 'Luigi',
            avatar: null,
            played: 1,
            wins: 1,
            winRate: null,
            bestScore: 8,
            isMe: true,
        };
        expect(body).toEqual({ gameId: 'alpha-game', mode: 'score', entries: [row], me: row });
        expect(JSON.stringify(body)).not.toContain(id);
    });

    it('answers an empty board and a null me when nobody played', async () => {
        const { base } = await start();
        const { token } = await register(base);

        const res = await get(base, '/api/games/alpha-game/leaderboard', token);

        expect(await res.json()).toEqual({
            gameId: 'alpha-game',
            mode: 'wins',
            entries: [],
            me: null,
        });
    });

    it('answers 401 without a token and with a garbage token', async () => {
        const { base } = await start();

        await expectError(
            await get(base, '/api/games/alpha-game/leaderboard'),
            401,
            'unauthenticated',
        );
        await expectError(
            await get(base, '/api/games/alpha-game/leaderboard', 'garbage'),
            401,
            'unauthenticated',
        );
    });

    it('answers 401 with an expired token', async () => {
        const { base } = await start();
        const { id } = await register(base);
        const twoHoursAgo = new Date(Date.now() - 2 * 3600 * 1000);
        const { token } = await signSessionToken(secret, { sub: id, ver: 0 }, twoHoursAgo, 3600);

        await expectError(
            await get(base, '/api/games/alpha-game/leaderboard', token),
            401,
            'unauthenticated',
        );
    });

    it('answers 401 after logout', async () => {
        const { base } = await start();
        const { token } = await register(base);
        await fetch(`${base}/api/auth/logout`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}` },
        });

        await expectError(
            await get(base, '/api/games/alpha-game/leaderboard', token),
            401,
            'unauthenticated',
        );
    });

    it('answers 404 UNKNOWN_GAME for a game outside the catalogue', async () => {
        const { base } = await start();
        const { token } = await register(base);

        await expectError(
            await get(base, '/api/games/nope/leaderboard', token),
            404,
            'unknownGame',
        );
    });

    it('answers 503 without a database', async () => {
        const { base } = await start(false);

        await expectError(
            await get(base, '/api/games/alpha-game/leaderboard', 'x'),
            503,
            'accountsUnavailable',
        );
    });

    it('answers a CORS preflight with Authorization', async () => {
        const { base } = await start();

        const res = await fetch(`${base}/api/games/alpha-game/leaderboard`, {
            method: 'OPTIONS',
            headers: {
                Origin: 'http://example.test',
                'Access-Control-Request-Method': 'GET',
                'Access-Control-Request-Headers': 'authorization',
            },
        });

        expect(res.status).toBeLessThan(300);
        expect(res.headers.get('access-control-allow-origin')).toBe('*');
        expect(res.headers.get('access-control-allow-headers')?.toLowerCase()).toContain(
            'authorization',
        );
    });

    it('keeps GET /api/games and the JSON 404 working', async () => {
        const { base } = await start();

        expect((await get(base, '/api/games')).status).toBe(200);
        expect((await get(base, '/api/games/alpha-game')).status).toBe(404);
        const unknown = await get(base, '/api/games/alpha-game/leaderboard/x');
        expect(unknown.status).toBe(404);
        const body = (await unknown.json()) as { error: string; message: unknown };
        expect(body.error).toBe('NOT_FOUND');
        expect(typeof body.message).toBe('string');
    });
});
