import { ObjectId, MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { registerAccount } from '../../src/accounts/accountService.js';
import type { AccountsOptions, UserDocument } from '../../src/accounts/accounts.types.js';
import { recordAchievement } from '../../src/accounts/achievements.js';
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
    url = `${mongod.getUri()}panic-control-achievements-test`;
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

describe('recordAchievement', () => {
    it('stores the first unlock with its date', async () => {
        await recordAchievement(db, userId, 'party', 'first-win', t1);

        const doc = await user();
        expect(doc?.achievements).toEqual([
            { gameId: 'party', achievementId: 'first-win', unlockedAt: t1 },
        ]);
        expect(doc?.updatedAt).toEqual(t1);
    });

    it('does nothing the second time and keeps the original date', async () => {
        await recordAchievement(db, userId, 'party', 'first-win', t1);
        await recordAchievement(db, userId, 'party', 'first-win', t2);

        const doc = await user();
        expect(doc?.achievements).toEqual([
            { gameId: 'party', achievementId: 'first-win', unlockedAt: t1 },
        ]);
        expect(doc?.updatedAt).toEqual(t1);
    });

    it('stores two different achievements side by side', async () => {
        await recordAchievement(db, userId, 'party', 'first-win', t1);
        await recordAchievement(db, userId, 'party', 'perfect-round', t2);

        expect((await user())?.achievements).toHaveLength(2);
    });

    it('stores the same achievement id for two different games', async () => {
        await recordAchievement(db, userId, 'party', 'first-win', t1);
        await recordAchievement(db, userId, 'other', 'first-win', t2);

        expect((await user())?.achievements.map((entry) => entry.gameId)).toEqual([
            'party',
            'other',
        ]);
    });

    it('creates the achievements array on a user document that has none', async () => {
        await db
            .collection<UserDocument>(usersCollectionName)
            .updateOne({ _id: new ObjectId(userId) }, { $unset: { achievements: '' } });
        expect((await user())?.achievements).toBeUndefined();

        await recordAchievement(db, userId, 'party', 'first-win', t1);

        expect((await user())?.achievements).toEqual([
            { gameId: 'party', achievementId: 'first-win', unlockedAt: t1 },
        ]);
    });

    it('ignores an invalid user id without throwing', async () => {
        await expect(
            recordAchievement(db, 'not-an-id', 'party', 'first-win', t1),
        ).resolves.toBeUndefined();
        expect((await user())?.achievements).toEqual([]);
    });
});
