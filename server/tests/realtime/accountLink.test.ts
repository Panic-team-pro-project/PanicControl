// Socket flows: a signed-in account is linked to its player in a room (issue #86).
import { MongoClient, type Db } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerAccount } from '../../src/accounts/accountService.js';
import type { AccountsOptions } from '../../src/accounts/accounts.types.js';
import { connectDatabase, usersCollectionName } from '../../src/database/database.js';
import { newConsole, newController, useSocketServer, watchPlayers } from './socketHarness.js';

const secret = 's'.repeat(32);
let mongod: MongoMemoryServer;
let url: string;
let db: Db | null = null;
let connected: Db;
let options: AccountsOptions;

beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    url = `${mongod.getUri()}panic-control-link-test`;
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

async function signUp(nickname: string, avatar?: string): Promise<string> {
    const result = await registerAccount(options, connected, secret, {
        nickname,
        password: 'abcdefg1',
    });
    if (!result.ok) {
        throw new Error(`registration failed: ${result.code}`);
    }
    if (avatar) {
        await connected
            .collection(usersCollectionName)
            .updateOne({ nickname }, { $set: { avatar } });
    }

    return result.response.token;
}

async function room() {
    const consoleSdk = newConsole();
    const updates = watchPlayers(consoleSdk);
    const roomCode = await consoleSdk.createRoom();

    return { roomCode, updates };
}

describe('account linked to a player', () => {
    it('takes the nickname and the avatar of the account, not the typed name', async () => {
        const token = await signUp('Luigi', 'avatar-02');
        const { roomCode, updates } = await room();

        await newController(token).joinRoom(roomCode, 'Typed');

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Luigi', avatar: 'avatar-02' }]);
        });
    });

    it('keeps a guest as today, without avatar', async () => {
        const { roomCode, updates } = await room();

        await newController().joinRoom(roomCode, 'Mario');

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', avatar: null }]);
        });
    });

    it('still checks that the typed name is a string', async () => {
        const token = await signUp('Luigi');
        const { roomCode } = await room();
        const controller = newController(token);

        await expect(controller.joinRoom(roomCode, 42 as unknown as string)).rejects.toThrow(
            'Invalid payload',
        );
    });

    it.each([
        ['an invalid token', async () => 'not-a-token'],
        [
            'a token from before the logout',
            async () => {
                const token = await signUp('Luigi', 'avatar-02');
                await connected
                    .collection(usersCollectionName)
                    .updateOne({ nickname: 'Luigi' }, { $inc: { sessionVersion: 1 } });

                return token;
            },
        ],
        [
            'a database that is not ready',
            async () => {
                const token = await signUp('Luigi', 'avatar-02');
                db = null;

                return token;
            },
        ],
        [
            'no JWT secret',
            async () => {
                const token = await signUp('Luigi', 'avatar-02');
                options.jwtSecret = null;

                return token;
            },
        ],
    ])('connects as a guest with %s', async (_label, makeToken) => {
        const token = await makeToken();
        const { roomCode, updates } = await room();

        await newController(token).joinRoom(roomCode, 'Typed');

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([{ name: 'Typed', avatar: null }]);
        });
    });

    it('refuses the same account twice while its seat is connected', async () => {
        const token = await signUp('Luigi');
        const { roomCode, updates } = await room();
        await newController(token).joinRoom(roomCode, 'A');

        await expect(newController(token).joinRoom(roomCode, 'B')).rejects.toThrow(
            'This account is already in the room.',
        );
        expect(updates.at(-1)).toHaveLength(1);
    });

    it('gives back its seat to the account that joins while it is disconnected', async () => {
        const token = await signUp('Luigi', 'avatar-02');
        const { roomCode, updates } = await room();
        const first = newController(token);
        const playerId = await first.joinRoom(roomCode, 'A');
        first.disconnect();
        await vi.waitFor(() => expect(updates.at(-1)).toMatchObject([{ isConnected: false }]));

        const rejoinedId = await newController(token).joinRoom(roomCode, 'B');

        expect(rejoinedId).toBe(playerId);
        await vi.waitFor(() => {
            expect(updates.at(-1)).toEqual([
                expect.objectContaining({ playerId, name: 'Luigi', isConnected: true }),
            ]);
        });
    });

    it('keeps the link when the player comes back with its token', async () => {
        const token = await signUp('Luigi', 'avatar-02');
        const { roomCode, updates } = await room();
        const first = newController(token);
        const playerId = await first.joinRoom(roomCode, 'A');
        first.disconnect();
        await vi.waitFor(() => expect(updates.at(-1)).toMatchObject([{ isConnected: false }]));

        await newController(token).reconnectToRoom(roomCode, 'Other', playerId);

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([
                { playerId, name: 'Luigi', avatar: 'avatar-02', isConnected: true },
            ]);
        });
    });

    it('keeps the link and the nickname when the player comes back without a token', async () => {
        const token = await signUp('Luigi', 'avatar-02');
        const { roomCode, updates } = await room();
        const first = newController(token);
        const playerId = await first.joinRoom(roomCode, 'A');
        first.disconnect();
        await vi.waitFor(() => expect(updates.at(-1)).toMatchObject([{ isConnected: false }]));

        await newController().reconnectToRoom(roomCode, 'Typed', playerId);

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([
                { playerId, name: 'Luigi', avatar: 'avatar-02', isConnected: true },
            ]);
        });
    });

    it('refuses a reconnection with the token of another account', async () => {
        const token = await signUp('Luigi');
        const other = await signUp('Mario');
        const { roomCode, updates } = await room();
        const first = newController(token);
        const playerId = await first.joinRoom(roomCode, 'A');
        first.disconnect();
        await vi.waitFor(() => expect(updates.at(-1)).toMatchObject([{ isConnected: false }]));

        await expect(newController(other).reconnectToRoom(roomCode, 'A', playerId)).rejects.toThrow(
            'This player is linked to another account.',
        );
        expect(updates.at(-1)).toMatchObject([{ name: 'Luigi', isConnected: false }]);
    });

    it('keeps a guest seat as a guest when it comes back with a token', async () => {
        const token = await signUp('Luigi', 'avatar-02');
        const { roomCode, updates } = await room();
        const first = newController();
        const playerId = await first.joinRoom(roomCode, 'Mario');
        first.disconnect();
        await vi.waitFor(() => expect(updates.at(-1)).toMatchObject([{ isConnected: false }]));

        await newController(token).reconnectToRoom(roomCode, 'Wario', playerId);

        await vi.waitFor(() => {
            expect(updates.at(-1)).toMatchObject([
                { playerId, name: 'Wario', avatar: null, isConnected: true },
            ]);
        });
    });

    it.each([
        ['empty', ''],
        ['profane', 'fuck'],
    ])(
        'refuses a guest seat coming back with a token and an %s typed name',
        async (_label, typed) => {
            const token = await signUp('Luigi', 'avatar-02');
            const { roomCode, updates } = await room();
            const first = newController();
            const playerId = await first.joinRoom(roomCode, 'Mario');
            first.disconnect();
            await vi.waitFor(() => expect(updates.at(-1)).toMatchObject([{ isConnected: false }]));

            await expect(
                newController(token).reconnectToRoom(roomCode, typed, playerId),
            ).rejects.toThrow('Invalid player name');
            expect(updates.at(-1)).toMatchObject([{ name: 'Mario', isConnected: false }]);
        },
    );
});
