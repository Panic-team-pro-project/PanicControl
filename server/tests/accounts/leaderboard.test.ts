import { ObjectId, MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { GameStatsDocument, UserDocument } from '../../src/accounts/accounts.types.js';
import { getLeaderboard } from '../../src/accounts/leaderboard.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';

let mongod: MongoMemoryServer;
let url: string;
let db: Db;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-leaderboard-test`;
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
});

afterEach(async () => {
    await db.client.close();
});

const day = (n: number): Date => new Date(Date.UTC(2026, 0, n));

function stat(
    played: number,
    wins: number,
    extra: { bestScore?: number; lastPlayedAt?: Date; gameId?: string } = {},
): GameStatsDocument {
    return {
        gameId: extra.gameId ?? 'party',
        played,
        wins,
        ...(extra.bestScore === undefined ? {} : { bestScore: extra.bestScore }),
        lastPlayedAt: extra.lastPlayedAt ?? day(1),
    };
}

async function addUser(
    nickname: string,
    stats: GameStatsDocument[],
    avatar?: UserDocument['avatar'],
): Promise<ObjectId> {
    const _id = new ObjectId();
    await db.collection<UserDocument>(usersCollectionName).insertOne({
        _id,
        nickname,
        passwordHash: 'hash',
        sessionVersion: 0,
        ...(avatar === undefined ? {} : { avatar }),
        favoriteGames: [],
        history: [],
        stats,
        achievements: [],
        createdAt: day(1),
        updatedAt: day(1),
    });

    return _id;
}

describe('getLeaderboard mode', () => {
    it('uses the score mode as soon as one player has a score and excludes the others', async () => {
        const noScore = await addUser('Noscore', [stat(9, 9)]);
        await addUser('Scorer', [stat(1, 0, { bestScore: 5 })]);

        const board = await getLeaderboard(db, 'party', noScore);

        expect(board.mode).toBe('score');
        expect(board.entries.map((e) => e.nickname)).toEqual(['Scorer']);
        expect(board.me).toBeNull();
    });

    it('uses the wins mode when nobody has a score', async () => {
        const id = await addUser('Luigi', [stat(2, 1)]);

        const board = await getLeaderboard(db, 'party', id);

        expect(board.mode).toBe('wins');
        expect(board.gameId).toBe('party');
        expect(board.entries).toHaveLength(1);
    });

    it('ignores the stats of other games', async () => {
        const id = await addUser('Luigi', [stat(3, 3, { gameId: 'other', bestScore: 99 })]);
        await addUser('Mario', [stat(1, 1)]);

        const board = await getLeaderboard(db, 'party', id);

        expect(board.mode).toBe('wins');
        expect(board.entries.map((e) => e.nickname)).toEqual(['Mario']);
        expect(board.me).toBeNull();
    });
});

describe('getLeaderboard order', () => {
    it('sorts the score mode by best score then earliest last game then nickname', async () => {
        const me = await addUser('Bob', [stat(1, 0, { bestScore: 10, lastPlayedAt: day(5) })]);
        await addUser('Zed', [stat(1, 0, { bestScore: 10, lastPlayedAt: day(2) })]);
        await addUser('Amy', [stat(1, 0, { bestScore: 10, lastPlayedAt: day(5) })]);
        await addUser('Top', [stat(1, 0, { bestScore: 20, lastPlayedAt: day(9) })]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries.map((e) => [e.rank, e.nickname])).toEqual([
            [1, 'Top'],
            [2, 'Zed'],
            [3, 'Amy'],
            [4, 'Bob'],
        ]);
    });

    it('sorts the wins mode by wins, then eligible win rate before ineligible', async () => {
        const me = await addUser('Few', [stat(2, 2)]);
        await addUser('Low', [stat(10, 2)]);
        await addUser('High', [stat(5, 2)]);
        await addUser('Best', [stat(3, 3)]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries.map((e) => e.nickname)).toEqual(['Best', 'High', 'Low', 'Few']);
    });

    it('puts a rated player before an unrated one at equal wins', async () => {
        const me = await addUser('Aaa', [stat(4, 2)]);
        await addUser('Zzz', [stat(10, 2)]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries.map((e) => e.nickname)).toEqual(['Zzz', 'Aaa']);
    });

    it('breaks wins ties by earliest last game then nickname', async () => {
        const me = await addUser('Bob', [stat(2, 1, { lastPlayedAt: day(3) })]);
        await addUser('Amy', [stat(2, 1, { lastPlayedAt: day(3) })]);
        await addUser('Zed', [stat(2, 1, { lastPlayedAt: day(1) })]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries.map((e) => e.nickname)).toEqual(['Zed', 'Amy', 'Bob']);
    });
});

describe('getLeaderboard ties', () => {
    it('gives unique consecutive ranks and a stable order to fully tied players', async () => {
        const me = await addUser('Bob', [stat(2, 1, { lastPlayedAt: day(3) })]);
        await addUser('Amy', [stat(2, 1, { lastPlayedAt: day(3) })]);

        const first = await getLeaderboard(db, 'party', me);
        const second = await getLeaderboard(db, 'party', me);

        expect(first.entries.map((e) => [e.rank, e.nickname])).toEqual([
            [1, 'Amy'],
            [2, 'Bob'],
        ]);
        expect(second.entries).toEqual(first.entries);
        expect(first.me).toMatchObject({ rank: 2, nickname: 'Bob' });
    });

    it('gives unique consecutive ranks to players tied on score', async () => {
        const me = await addUser('Bob', [stat(1, 0, { bestScore: 7 })]);
        await addUser('Amy', [stat(1, 0, { bestScore: 7 })]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries.map((e) => e.rank)).toEqual([1, 2]);
    });
});

describe('getLeaderboard top and me', () => {
    it('caps the top at 10 and gives the true rank to a caller outside it', async () => {
        for (let i = 0; i < 11; i += 1) {
            await addUser(`P${String(i).padStart(2, '0')}`, [stat(1, 0, { bestScore: 100 - i })]);
        }
        const me = await addUser('Last', [stat(1, 0, { bestScore: 1 })]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries).toHaveLength(10);
        expect(board.entries.some((e) => e.isMe)).toBe(false);
        expect(board.me).toMatchObject({ rank: 12, nickname: 'Last', isMe: true });
    });

    it('flags the caller inside the top and returns the same row as me', async () => {
        const me = await addUser('Luigi', [stat(1, 0, { bestScore: 5 })]);
        await addUser('Mario', [stat(1, 0, { bestScore: 3 })]);

        const board = await getLeaderboard(db, 'party', me);

        expect(board.entries.map((e) => e.isMe)).toEqual([true, false]);
        expect(board.me).toEqual(board.entries[0]);
    });

    it('returns me as null when the caller never played the game', async () => {
        const me = await addUser('Luigi', []);
        await addUser('Mario', [stat(1, 1)]);

        expect((await getLeaderboard(db, 'party', me)).me).toBeNull();
    });
});

describe('getLeaderboard entries', () => {
    it('exposes only the public keys, with a null avatar by default', async () => {
        const me = await addUser('Luigi', [stat(2, 1, { bestScore: 4 })]);

        const [entry] = (await getLeaderboard(db, 'party', me)).entries;

        expect(entry).toEqual({
            rank: 1,
            nickname: 'Luigi',
            avatar: null,
            played: 2,
            wins: 1,
            winRate: null,
            bestScore: 4,
            isMe: true,
        });
    });

    it('omits bestScore in the wins mode and computes the win rate from 5 games', async () => {
        const me = await addUser('Luigi', [stat(5, 2)], 'avatar-01');
        const [entry] = (await getLeaderboard(db, 'party', me)).entries;

        expect(entry).toEqual({
            rank: 1,
            nickname: 'Luigi',
            avatar: 'avatar-01',
            played: 5,
            wins: 2,
            winRate: 0.4,
            isMe: true,
        });
    });
});
