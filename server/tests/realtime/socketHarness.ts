// Test harness for the socket flows: an in-process Socket.IO server running the SocketManager,
// with the real ConsoleSDK and ControllerSDK as clients. Each test file calls useSocketServer().
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { ClientEvents, ServerEvents } from 'common/events';
import type { GameInfo } from 'common/gameManifest';
import { ConsoleSDK, ControllerSDK, PanicControlError } from '../../../sdk/src/index.js';
import { SocketChannel } from '../../../sdk/src/channels/socketChannel.js';
import type { PlayerListInfo } from '../../../sdk/src/index.js';
// The SDK hides its socket, and some cases need a client that sends what the SDK never would
import { io as rawIo } from '../../../sdk/node_modules/socket.io-client/build/esm/index.js';
import type { Socket as RawSocket } from '../../../sdk/node_modules/socket.io-client/build/esm/index.js';
import type { AccountsOptions } from '../../src/accounts/accounts.types.js';
import { Catalogue } from '../../src/games/catalogue.js';
import { SocketManager } from '../../src/realtime/socketManager.js';

export type { RawSocket };

// How long the server waits for a disconnected player to come back
export const PLAYER_GRACE_TIME = 30_000;
// Same for a disconnected console
export const CONSOLE_GRACE_TIME = 30_000;

export function manifest(
    id: string,
    name: string,
    minPlayers: number,
    maxPlayers: number,
    controllerComponents: GameInfo['controllerComponents'] = ['button'],
): GameInfo {
    return {
        id,
        name,
        version: '1.0.0',
        minPlayers,
        maxPlayers,
        durationMinutes: 5,
        controllerComponents,
        accessibilityFeatures: [],
        entry: { screen: 'screen.html' },
        screenUrl: `/games/${id}/screen.html`,
    };
}

// Sorted by name by the catalogue: Duo, Party, Zeta. Duo is selected when a room is created.
export const DUO = manifest('duo', 'Duo', 2, 2);
export const PARTY: GameInfo = {
    ...manifest('party', 'Party', 1, 8),
    achievements: [
        { id: 'first-win', name: 'First win', description: 'Win a match' },
        { id: 'perfect-round', name: 'Perfect round', description: 'Lose no life' },
    ],
};
export const ZETA = manifest('zeta', 'Zeta', 1, 8);
// Alone in its catalogue in the controller layout tests
export const RICH = manifest('rich', 'Rich', 1, 8, ['button', 'choice', 'text']);

let io: Server;
let url: string;
const clients: { disconnect(): void }[] = [];

async function startServer(catalogue: Catalogue, accounts?: AccountsOptions): Promise<void> {
    const httpServer = createServer();
    io = new Server(httpServer);
    new SocketManager(io, catalogue, accounts);

    await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
}

async function stopServer(): Promise<void> {
    for (const client of clients.splice(0)) {
        client.disconnect();
    }
    await new Promise<void>((resolve) => io.close(() => resolve()));
}

// Starts a server with the Duo, Party and Zeta games before each test and stops it after
export function useSocketServer(accounts?: () => AccountsOptions | undefined): void {
    beforeEach(async () => {
        vi.spyOn(console, 'log').mockImplementation(() => {});
        vi.spyOn(console, 'warn').mockImplementation(() => {});

        await startServer(new Catalogue([ZETA, DUO, PARTY]), accounts?.());
    });

    afterEach(async () => {
        vi.useRealTimers();
        await stopServer();
        vi.restoreAllMocks();
    });
}

export function newConsole(): ConsoleSDK {
    const sdk = new ConsoleSDK({ serverUrl: url });
    clients.push(sdk);
    return sdk;
}

export function newController(token?: string): ControllerSDK {
    const sdk =
        token === undefined
            ? new ControllerSDK({ serverUrl: url })
            : new ControllerSDK({ channel: new SocketChannel(rawIo(url, { auth: { token } })) });
    clients.push(sdk);
    return sdk;
}

// Every player list the console receives, the latest last
export function watchPlayers(consoleSdk: ConsoleSDK): PlayerListInfo[][] {
    const updates: PlayerListInfo[][] = [];
    consoleSdk.onUpdatePlayers((players) => updates.push(players));
    return updates;
}

// Number of sockets connected to the server
export function connectedSockets(): number {
    return io.sockets.sockets.size;
}

// Arguments of every call of a listener, in order
export function collect<T extends unknown[]>(
    subscribe: (cb: (...args: T) => void) => () => void,
): T[] {
    const received: T[] = [];
    subscribe((...args) => received.push(args));
    return received;
}

// A room with a console and `playerCount` controllers, the first one being the host
export async function lobby(
    playerCount: number,
): Promise<{ consoleSdk: ConsoleSDK; roomCode: string; controllers: ControllerSDK[] }> {
    const consoleSdk = newConsole();
    const roomCode = await consoleSdk.createRoom();
    const controllers: ControllerSDK[] = [];
    for (let i = 0; i < playerCount; i++) {
        const controller = newController();
        await controller.joinRoom(roomCode, `Player${i + 1}`);
        controllers.push(controller);
    }
    return { consoleSdk, roomCode, controllers };
}

// The host moves the selection from Duo to Party, which accepts any number of players
export async function selectParty(host: ControllerSDK): Promise<void> {
    host.navigateCatalogue('right');
    await vi.waitFor(() => expect(host.selectedGame?.id).toBe('party'));
}

// Error code of a refused request, or 'RESOLVED' when it was accepted
export async function codeOf(request: Promise<unknown>): Promise<string> {
    try {
        await request;
    } catch (error) {
        if (error instanceof PanicControlError) return error.code;
        throw error;
    }
    return 'RESOLVED';
}

// A client that is not the SDK, already joined as a player
export async function joinRaw(
    roomCode: string,
    name: string,
): Promise<{ socket: RawSocket; playerId: string }> {
    const socket = rawSocket();
    const joined = new Promise<{ playerId: string }>((resolve) =>
        socket.once(ClientEvents.playerJoined, resolve),
    );
    socket.emit(ServerEvents.joinRoom, roomCode, name);
    return { socket, playerId: (await joined).playerId };
}

// URL of the running test server
export function serverUrl(): string {
    return url;
}

// Restarts the server with another catalogue
export async function restartServer(catalogue: Catalogue): Promise<void> {
    await stopServer();
    await startServer(catalogue);
}

// A raw Socket.IO client, disconnected after the test
export function rawSocket(): RawSocket {
    const socket = rawIo(url);
    clients.push(socket);
    return socket;
}

// A raw client that created a room, like a console
export async function rawConsole(): Promise<{ socket: RawSocket; roomCode: string }> {
    const socket = rawSocket();
    const created = new Promise<{ roomCode: string }>((resolve) =>
        socket.once(ClientEvents.roomCreated, resolve),
    );
    socket.emit(ServerEvents.createRoom);
    return { socket, roomCode: (await created).roomCode };
}
