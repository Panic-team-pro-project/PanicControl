import { ObjectId, MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { registerAccount } from '../../src/accounts/accountService.js';
import type { AccountsOptions, UserDocument } from '../../src/accounts/accounts.types.js';
import { recordMatchResults } from '../../src/accounts/matchResults.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';

const secret = 's'.repeat(32);
const options: AccountsOptions = {
    getDb: () => null,
    jwtSecret: secret,
    bcryptCost: 4,
    sessionTtlSeconds: 3600,
    rateLimit: { windowMs: 60_000, limit: 100 },
    corsOrigin: '*',
};
let mongod: MongoMemoryServer;
let url: string;
let db: Db;
let userId: string;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-match-test`;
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
    const database = await connectDatabase(url);
    if (!database) {
        throw new Error('connectDatabase returned null');
    }
    db = database;
    const result = await registerAccount(options, db, secret, {
        nickname: 'Luigi',
        password: 'abcdefg1',
    });
    if (!result.ok) {
        throw new Error(`registration failed: ${result.code}`);
    }
    userId = result.response.user.id;
});

afterEach(async () => {
    await db.client.close();
});

function user(): Promise<UserDocument | null> {
    return db.collection<UserDocument>(usersCollectionName).findOne({ _id: new ObjectId(userId) });
}

const t1 = new Date('2026-01-01T10:00:00Z');
const t2 = new Date('2026-01-01T11:00:00Z');

describe('recordMatchResults', () => {
    it('creates the stats and the history on the first match', async () => {
        await recordMatchResults(db, 'party', [{ userId, won: true, score: 7 }], t1);

        const doc = await user();
        expect(doc?.stats).toEqual([
            { gameId: 'party', played: 1, wins: 1, bestScore: 7, lastPlayedAt: t1 },
        ]);
        expect(doc?.history).toEqual([{ gameId: 'party', endedAt: t1, won: true, score: 7 }]);
        expect(doc?.updatedAt).toEqual(t1);
    });

    it('increments the stats on the next matches and only counts wins', async () => {
        await recordMatchResults(db, 'party', [{ userId, won: true, score: 7 }], t1);
        await recordMatchResults(db, 'party', [{ userId, won: false, score: 3 }], t2);

        const doc = await user();
        expect(doc?.stats).toEqual([
            { gameId: 'party', played: 2, wins: 1, bestScore: 7, lastPlayedAt: t2 },
        ]);
        expect(doc?.history).toHaveLength(2);
        expect(doc?.updatedAt).toEqual(t2);
    });

    it('keeps the best score and raises it when beaten', async () => {
        await recordMatchResults(db, 'party', [{ userId, won: true, score: 7 }], t1);
        await recordMatchResults(db, 'party', [{ userId, won: true, score: 9 }], t2);
        await recordMatchResults(db, 'party', [{ userId, won: true }], t2);

        expect((await user())?.stats[0]?.bestScore).toBe(9);
    });

    it('never sets a best score when no score is sent', async () => {
        await recordMatchResults(db, 'party', [{ userId, won: false }], t1);
        await recordMatchResults(db, 'party', [{ userId, won: true }], t2);

        const doc = await user();
        expect(doc?.stats[0]).not.toHaveProperty('bestScore');
        expect(doc?.history[0]).not.toHaveProperty('score');
    });

    it('keeps one stats entry per game', async () => {
        await recordMatchResults(db, 'party', [{ userId, won: true }], t1);
        await recordMatchResults(db, 'duo', [{ userId, won: false }], t2);

        const doc = await user();
        expect(doc?.stats.map((s) => [s.gameId, s.played])).toEqual([
            ['party', 1],
            ['duo', 1],
        ]);
    });

    it('caps the history at 50 entries and drops the oldest', async () => {
        for (let i = 0; i < 52; i++) {
            await recordMatchResults(db, 'party', [{ userId, won: true, score: i }], new Date(i));
        }

        const doc = await user();
        expect(doc?.history).toHaveLength(50);
        expect(doc?.history[0]?.score).toBe(2);
        expect(doc?.history.at(-1)?.score).toBe(51);
        expect(doc?.stats[0]?.played).toBe(52);
    });

    it('records concurrent matches of a new game without losing one', async () => {
        await Promise.all(
            [1, 2, 3, 4].map(() => recordMatchResults(db, 'party', [{ userId, won: true }], t1)),
        );

        const doc = await user();
        expect(doc?.stats).toHaveLength(1);
        expect(doc?.stats[0]?.played).toBe(4);
        expect(doc?.history).toHaveLength(4);
    });

    it('ignores an unknown account and an invalid user id', async () => {
        const unknown = new ObjectId().toHexString();

        await expect(
            recordMatchResults(
                db,
                'party',
                [
                    { userId: unknown, won: true },
                    { userId: 'not-an-id', won: true },
                    { userId, won: true },
                ],
                t1,
            ),
        ).resolves.toBeUndefined();

        expect(await db.collection(usersCollectionName).countDocuments()).toBe(1);
        expect((await user())?.stats[0]?.played).toBe(1);
    });
});
