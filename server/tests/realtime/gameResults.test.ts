// Socket flows: the console declares the end of a match (end_game) and accounts get their stats.
import { ObjectId, MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import { registerAccount } from '../../src/accounts/accountService.js';
import type { AccountsOptions, UserDocument } from '../../src/accounts/accounts.types.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';
import type { ControllerSDK } from '../../../sdk/src/index.js';
import {
    collect,
    joinRaw,
    newController,
    rawConsole,
    rawSocket,
    selectParty,
    useSocketServer,
} from './socketHarness.js';
import type { RawSocket } from './socketHarness.js';

type Ack = { ok: true } | { ok: false; error: { code: string } };

const secret = 's'.repeat(32);
let mongod: MongoMemoryServer;
let url: string;
let db: Db | null = null;
let connected: Db;
let options: AccountsOptions;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-results-test`;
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
    connected = database;
    db = database;
    options = {
        getDb: () => db,
        jwtSecret: secret,
        bcryptCost: 4,
        sessionTtlSeconds: 3600,
        rateLimit: { windowMs: 60_000, limit: 100 },
        corsOrigin: '*',
    };
});

afterEach(async () => {
    await connected.client.close();
});

useSocketServer(() => options);

async function signUp(nickname: string): Promise<{ token: string; userId: string }> {
    const result = await registerAccount(options, connected, secret, {
        nickname,
        password: 'abcdefg1',
    });
    if (!result.ok) {
        throw new Error(`registration failed: ${result.code}`);
    }

    return { token: result.response.token, userId: result.response.user.id };
}

function userDoc(userId: string): Promise<UserDocument | null> {
    return connected
        .collection<UserDocument>(usersCollectionName)
        .findOne({ _id: new ObjectId(userId) });
}

interface Match {
    console_: { socket: RawSocket; roomCode: string };
    host: ControllerSDK;
    hostId: string;
    guest: ControllerSDK;
    guestId: string;
    userId: string;
}

// A raw console, a signed-in host and a guest, in a started game
async function playing(): Promise<Match> {
    const { token, userId } = await signUp('Luigi');
    const console_ = await rawConsole();
    const host = newController(token);
    const hostId = await host.joinRoom(console_.roomCode, 'Typed');
    const guest = newController();
    const guestId = await guest.joinRoom(console_.roomCode, 'Guest');
    await selectParty(host);
    const started = collect((cb) => host.onGameStarted(cb));
    await host.startGame();
    await vi.waitFor(() => expect(started).toHaveLength(1));

    return { console_, host, hostId, guest, guestId, userId };
}

async function endGame(socket: RawSocket, payload: unknown): Promise<string> {
    const ack = (await socket.emitWithAck(ServerEvents.endGame, payload)) as Ack;

    return ack.ok ? 'OK' : ack.error.code;
}

describe('end_game', () => {
    it('records the signed-in player only, never a guest', async () => {
        const { console_, hostId, guestId, userId } = await playing();

        expect(
            await endGame(console_.socket, {
                results: [
                    { playerId: hostId, won: true, score: 42 },
                    { playerId: guestId, won: false, score: 5 },
                ],
            }),
        ).toBe('OK');

        const doc = await userDoc(userId);
        expect(doc?.history).toEqual([
            expect.objectContaining({ gameId: 'party', won: true, score: 42 }),
        ]);
        expect(doc?.stats).toEqual([
            expect.objectContaining({ gameId: 'party', played: 1, wins: 1, bestScore: 42 }),
        ]);
        expect(await connected.collection(usersCollectionName).countDocuments()).toBe(1);
    });

    it('keeps the game running and counts a second end_game as another match', async () => {
        const { console_, hostId, userId } = await playing();

        expect(await endGame(console_.socket, { results: [{ playerId: hostId, won: true }] })).toBe(
            'OK',
        );
        expect(
            await endGame(console_.socket, { results: [{ playerId: hostId, won: false }] }),
        ).toBe('OK');

        const doc = await userDoc(userId);
        expect(doc?.stats[0]).toMatchObject({ played: 2, wins: 1 });
        expect(doc?.history).toHaveLength(2);
    });

    it('records nothing when the game is stopped without end_game', async () => {
        const { host, userId } = await playing();

        const stopped = collect((cb) => host.onGameStopped(cb));
        await host.stopGame();

        await vi.waitFor(() => expect(stopped).toHaveLength(1));
        const doc = await userDoc(userId);
        expect(doc?.stats).toEqual([]);
        expect(doc?.history).toEqual([]);
    });

    it('refuses a controller with NOT_CONSOLE', async () => {
        const { console_, hostId } = await playing();
        const { socket } = await joinRaw(console_.roomCode, 'Raw');

        expect(await endGame(socket, { results: [{ playerId: hostId, won: true }] })).toBe(
            'NOT_CONSOLE',
        );
    });

    it('refuses a console without a running game with NO_GAME_RUNNING', async () => {
        const console_ = await rawConsole();

        expect(await endGame(console_.socket, { results: [] })).toBe('NO_GAME_RUNNING');
    });

    it.each([
        ['a missing results list', {}],
        ['an entry without won', { results: [{ playerId: 'x' }] }],
        ['a NaN score', { results: [{ playerId: 'x', won: true, score: NaN }] }],
        ['a null payload', null],
    ])('refuses %s with INVALID_PAYLOAD and records nothing', async (_label, payload) => {
        const { console_, userId } = await playing();

        expect(await endGame(console_.socket, payload)).toBe('INVALID_PAYLOAD');
        expect((await userDoc(userId))?.history).toEqual([]);
    });

    it('refuses a duplicated player with INVALID_PAYLOAD', async () => {
        const { console_, hostId, userId } = await playing();

        expect(
            await endGame(console_.socket, {
                results: [
                    { playerId: hostId, won: true },
                    { playerId: hostId, won: false },
                ],
            }),
        ).toBe('INVALID_PAYLOAD');
        expect((await userDoc(userId))?.history).toEqual([]);
    });

    it('refuses an unknown player with PLAYER_NOT_FOUND and records nothing', async () => {
        const { console_, hostId, userId } = await playing();

        expect(
            await endGame(console_.socket, {
                results: [
                    { playerId: hostId, won: true },
                    { playerId: 'ghost', won: true },
                ],
            }),
        ).toBe('PLAYER_NOT_FOUND');
        expect((await userDoc(userId))?.history).toEqual([]);
    });

    it('accepts empty results and records nothing', async () => {
        const { console_, userId } = await playing();

        expect(await endGame(console_.socket, { results: [] })).toBe('OK');
        expect((await userDoc(userId))?.stats).toEqual([]);
    });

    it('accepts the results when the database is unavailable', async () => {
        const { console_, hostId, userId } = await playing();
        db = null;

        expect(await endGame(console_.socket, { results: [{ playerId: hostId, won: true }] })).toBe(
            'OK',
        );
        expect((await userDoc(userId))?.history).toEqual([]);
    });

    it('accepts the results when the write fails', async () => {
        const { console_, hostId } = await playing();
        const broken = { collection: () => ({ updateOne: () => Promise.reject(new Error('x')) }) };
        db = broken as unknown as Db;

        expect(await endGame(console_.socket, { results: [{ playerId: hostId, won: true }] })).toBe(
            'OK',
        );
    });

    it('records a signed-in player who is disconnected but still in grace time', async () => {
        const { console_, host, hostId, userId } = await playing();
        const dropped = collect<[{ playerId: string; isConnected: boolean }[]]>((cb) => {
            console_.socket.on(ClientEvents.updatePlayers, cb);
            return () => console_.socket.off(ClientEvents.updatePlayers, cb);
        });
        host.disconnect();
        await vi.waitFor(() =>
            expect(dropped.at(-1)?.[0]).toContainEqual(
                expect.objectContaining({ playerId: hostId, isConnected: false }),
            ),
        );

        expect(await endGame(console_.socket, { results: [{ playerId: hostId, won: true }] })).toBe(
            'OK',
        );
        expect((await userDoc(userId))?.history).toEqual([
            expect.objectContaining({ gameId: 'party', won: true }),
        ]);
    });

    it('refuses a socket that is not in any room with NOT_IN_ROOM', async () => {
        expect(await endGame(rawSocket(), { results: [] })).toBe('NOT_IN_ROOM');
    });
});
