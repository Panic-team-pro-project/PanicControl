// Socket flows: the console unlocks an achievement (unlock_achievement) for a player.
import { ObjectId, MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ServerEvents } from 'common/events';
import { registerAccount } from '../../src/accounts/accountService.js';
import type { AccountsOptions, UserDocument } from '../../src/accounts/accounts.types.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';
import { Catalogue } from '../../src/games/catalogue.js';
import type { ControllerSDK } from '../../../sdk/src/index.js';
import {
    collect,
    joinRaw,
    newController,
    rawConsole,
    rawSocket,
    selectParty,
    restartServer,
    useSocketServer,
    manifest,
    PARTY,
} from './socketHarness.js';
import type { RawSocket } from './socketHarness.js';

type Ack = { ok: true } | { ok: false; error: { code: string } };

const secret = 's'.repeat(32);
let mongod: MongoMemoryServer;
let url: string;
let connected: Db;
let options: AccountsOptions;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-achievements-socket-test`;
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
    options = {
        getDb: () => connected,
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

function userDoc(userId: string): Promise<UserDocument | null> {
    return connected
        .collection<UserDocument>(usersCollectionName)
        .findOne({ _id: new ObjectId(userId) });
}

interface Match {
    console_: { socket: RawSocket; roomCode: string };
    host: ControllerSDK;
    hostId: string;
    guestId: string;
    userId: string;
}

// A raw console, a signed-in host and a guest, in a started game
async function playing(): Promise<Match> {
    const result = await registerAccount(options, connected, secret, {
        nickname: 'Luigi',
        password: 'abcdefg1',
    });
    if (!result.ok) {
        throw new Error(`registration failed: ${result.code}`);
    }
    const console_ = await rawConsole();
    const host = newController(result.response.token);
    const hostId = await host.joinRoom(console_.roomCode, 'Typed');
    const guest = newController();
    const guestId = await guest.joinRoom(console_.roomCode, 'Guest');
    await selectParty(host);
    const started = collect((cb) => host.onGameStarted(cb));
    await host.startGame();
    await vi.waitFor(() => expect(started).toHaveLength(1));

    return { console_, host, hostId, guestId, userId: result.response.user.id };
}

async function unlock(socket: RawSocket, payload: unknown): Promise<string> {
    const ack = (await socket.emitWithAck(ServerEvents.unlockAchievement, payload)) as Ack;

    return ack.ok ? 'OK' : ack.error.code;
}

describe('unlock_achievement', () => {
    it('stores the achievement of a signed-in player once, even when sent twice', async () => {
        const { console_, hostId, userId } = await playing();
        const payload = { playerId: hostId, achievementId: 'first-win' };

        expect(await unlock(console_.socket, payload)).toBe('OK');
        const first = (await userDoc(userId))?.achievements;
        expect(await unlock(console_.socket, payload)).toBe('OK');

        expect(first).toEqual([
            expect.objectContaining({ gameId: 'party', achievementId: 'first-win' }),
        ]);
        expect((await userDoc(userId))?.achievements).toEqual(first);
    });

    it('acks a guest and stores nothing', async () => {
        const { console_, guestId, userId } = await playing();

        expect(
            await unlock(console_.socket, { playerId: guestId, achievementId: 'first-win' }),
        ).toBe('OK');
        expect((await userDoc(userId))?.achievements).toEqual([]);
    });

    it('refuses an achievement the game does not declare', async () => {
        const { console_, hostId, userId } = await playing();

        expect(await unlock(console_.socket, { playerId: hostId, achievementId: 'nope' })).toBe(
            'UNKNOWN_ACHIEVEMENT',
        );
        expect((await userDoc(userId))?.achievements).toEqual([]);
    });

    it('refuses an achievement declared by another game of the catalogue', async () => {
        const other = {
            ...manifest('other', 'Other', 1, 8),
            achievements: [{ id: 'other-only', name: 'Other', description: 'Only in Other' }],
        };
        await restartServer(new Catalogue([other, PARTY]));
        const console_ = await rawConsole();
        const host = newController();
        const hostId = await host.joinRoom(console_.roomCode, 'Typed');
        await selectParty(host);
        const started = collect((cb) => host.onGameStarted(cb));
        await host.startGame();
        await vi.waitFor(() => expect(started).toHaveLength(1));

        expect(
            await unlock(console_.socket, { playerId: hostId, achievementId: 'other-only' }),
        ).toBe('UNKNOWN_ACHIEVEMENT');
        expect(
            await unlock(console_.socket, { playerId: hostId, achievementId: 'first-win' }),
        ).toBe('OK');
    });

    it('still acks a signed-in player when the database is unavailable', async () => {
        const { console_, hostId } = await playing();
        options.getDb = () => null;

        expect(
            await unlock(console_.socket, { playerId: hostId, achievementId: 'first-win' }),
        ).toBe('OK');
    });

    it('refuses an unknown player', async () => {
        const { console_ } = await playing();

        expect(
            await unlock(console_.socket, { playerId: 'ghost', achievementId: 'first-win' }),
        ).toBe('PLAYER_NOT_FOUND');
    });

    it.each([
        ['a null payload', null],
        ['a missing achievementId', { playerId: 'x' }],
        ['a badly formatted achievementId', { playerId: 'x', achievementId: 'First Win' }],
    ])('refuses %s with INVALID_PAYLOAD', async (_label, payload) => {
        const { console_ } = await playing();

        expect(await unlock(console_.socket, payload)).toBe('INVALID_PAYLOAD');
    });

    it('refuses a controller with NOT_CONSOLE', async () => {
        const { console_, hostId } = await playing();
        const { socket } = await joinRaw(console_.roomCode, 'Raw');

        expect(await unlock(socket, { playerId: hostId, achievementId: 'first-win' })).toBe(
            'NOT_CONSOLE',
        );
    });

    it('refuses a console without a running game with NO_GAME_RUNNING', async () => {
        const console_ = await rawConsole();

        expect(await unlock(console_.socket, { playerId: 'x', achievementId: 'first-win' })).toBe(
            'NO_GAME_RUNNING',
        );
    });

    it('refuses a socket that is not in any room with NOT_IN_ROOM', async () => {
        expect(await unlock(rawSocket(), { playerId: 'x', achievementId: 'first-win' })).toBe(
            'NOT_IN_ROOM',
        );
    });
});
