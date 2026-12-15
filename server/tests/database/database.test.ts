import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { MongoClient, type Db } from 'mongodb';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';

describe('database', () => {
    let mongod: MongoMemoryServer;
    let url: string;

    beforeAll(async () => {
        mongod = await MongoMemoryServer.create();
        url = `${mongod.getUri()}panic-control-test`;
    }, 120_000);

    afterAll(async () => {
        await mongod.stop();
    }, 60_000);

    const opened: Db[] = [];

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
        await Promise.all(opened.splice(0).map((db) => db.client.close()));
    });

    async function connect(): Promise<Db> {
        const db = await connectDatabase(url);
        if (!db) {
            throw new Error('connectDatabase returned null');
        }
        opened.push(db);

        return db;
    }

    async function readIndexes(): Promise<Record<string, unknown>[]> {
        const client = new MongoClient(url);
        try {
            return await client.db().collection(usersCollectionName).indexes();
        } finally {
            await client.close();
        }
    }

    it('connects and creates the users indexes', async () => {
        await connect();

        const indexes = await readIndexes();
        const byName = new Map(indexes.map((index) => [index.name, index]));
        expect(byName.get('nickname_unique')).toMatchObject({
            key: { nickname: 1 },
            unique: true,
            collation: { locale: 'en', strength: 2 },
        });
        expect(byName.get('stats_bestScore')?.key).toEqual({
            'stats.gameId': 1,
            'stats.bestScore': -1,
        });
        expect(byName.get('stats_wins')?.key).toEqual({ 'stats.gameId': 1, 'stats.wins': -1 });
    });

    it('rejects nicknames that differ only by case', async () => {
        const db = await connect();
        const users = db.collection(usersCollectionName);

        await users.insertOne({ nickname: 'Bob' });

        await expect(users.insertOne({ nickname: 'bob' })).rejects.toMatchObject({ code: 11000 });
    });

    it('can run twice on the same database', async () => {
        await connect();
        await connect();
    });

    it('returns null and warns when MongoDB is unreachable', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const db = await connectDatabase('mongodb://127.0.0.1:1/test', {
            serverSelectionTimeoutMS: 500,
        });

        expect(db).toBeNull();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('MongoDB indisponible'));
    });

    it('does not log credentials from the URL', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        await connectDatabase('mongodb://user:secret@127.0.0.1:1/test', {
            serverSelectionTimeoutMS: 500,
        });

        expect(warn).toHaveBeenCalled();
        expect(String(warn.mock.calls[0]?.[0])).not.toContain('secret');
    });

    it('returns null and warns on a malformed URL', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        await expect(connectDatabase('localhost:27017')).resolves.toBeNull();

        expect(warn).toHaveBeenCalledWith(expect.stringContaining('MongoDB indisponible'));
    });

    it('returns null and warns when an index cannot be created', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const client = new MongoClient(url);
        try {
            await client
                .db()
                .collection(usersCollectionName)
                .createIndex({ other: 1 }, { name: 'nickname_unique' });
        } finally {
            await client.close();
        }

        await expect(connectDatabase(url)).resolves.toBeNull();

        expect(warn).toHaveBeenCalledWith(expect.stringContaining('MongoDB indisponible'));
    });
});
