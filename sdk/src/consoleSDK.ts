import eventsCodes from 'common';
import type { GameStopReason, StopGamePayload } from 'common';
import type { ControllerLayout } from 'common/controllerLayout';
import type { GameInfo } from 'common/gameManifest';
import { selectChannel } from './channelFactory.js';
import type { Channel } from './channel.js';
import type { SocketFactory } from './channelFactory.js';
import { PanicControlError } from './errors.js';
import { readStopReason } from './gameStop.js';
import { resolveCatalogueUrls, resolveGameUrl, resolveOptionalGameUrl } from './gameUrls.js';
import type { ConsoleSDKOptions, PlayerListInfo } from './Types/consoleTypes.js';
import type {
    CatalogueState,
    DataArgs,
    EventKey,
    MessageMap,
    TrafficEntry,
} from './Types/sharedTypes.js';

const { ClientEvents, ServerEvents } = eventsCodes;

/**
 * Screen side of a game: creates the room, sees the players, receives their actions and talks
 * back to their phones.
 *
 * @typeParam A Actions the controllers send, as `{ eventName: dataType }` (`void` for no data).
 * @typeParam M Messages the screen sends to the controllers, same shape.
 */
export class ConsoleSDKCore<A extends object = MessageMap, M extends object = MessageMap> {
    private readonly channel: Channel;
    private readonly debug: boolean;
    private readonly serverUrl: string | undefined;
    private currentGame: GameInfo | null = null;
    private currentCatalogue: CatalogueState | null = null;

    private nextPingId = 0;
    private readonly pendingPings = new Map<
        number,
        { playerId: string; startedAt: number; resolve: (ms: number) => void }
    >();
    private readonly cancels = new Set<(error: PanicControlError) => void>();
    private disconnected = false;

    public roomCode: string | null = null;

    constructor(options: ConsoleSDKOptions = {}, socketFactory: SocketFactory | null = null) {
        this.debug = options.debug ?? false;
        this.serverUrl = options.channel === undefined ? options.serverUrl : undefined;
        this.channel = selectChannel(options, socketFactory);

        this.channel.on('connect', () => {
            this.log(`console connected (id: ${this.channel.id})`);
        });
        this.channel.on('disconnect', (reason: string) => {
            this.warn(`console disconnected: ${reason}`);
        });
        this.channel.on(ClientEvents.CATALOGUE, (state: CatalogueState) => {
            this.currentCatalogue = resolveCatalogueUrls(state, this.serverUrl);
        });
        this.channel.on(
            ClientEvents.CATALOGUE_SELECTION,
            (data: { selectedGame: GameInfo | null }) => {
                if (this.currentCatalogue) {
                    this.currentCatalogue = {
                        ...this.currentCatalogue,
                        selectedGameId: data.selectedGame?.id ?? null,
                    };
                }
            },
        );
        this.channel.on(ClientEvents.GAME_STARTED, (game: GameInfo) => {
            this.currentGame = resolveGameUrl(game, this.serverUrl);
        });
        this.channel.on(ClientEvents.GAME_STOPPED, () => {
            this.currentGame = null;
        });
        this.channel.on(
            ClientEvents.LATENCY_PONG,
            (data: { playerId?: unknown; pingId?: unknown }) => {
                if (typeof data?.pingId !== 'number') {
                    return;
                }

                const pending = this.pendingPings.get(data.pingId);
                if (!pending || pending.playerId !== data.playerId) {
                    return;
                }

                this.pendingPings.delete(data.pingId);
                pending.resolve(performance.now() - pending.startedAt);
            },
        );
    }

    /** The game currently running in the room, `null` in the lobby. */
    get game(): GameInfo | null {
        return this.currentGame;
    }

    /** The games available and the one selected, `null` until the server sent them. */
    get catalogue(): CatalogueState | null {
        return this.currentCatalogue;
    }

    private log(message: string): void {
        if (this.debug) {
            console.log(`[PanicControl] ${message}`);
        }
    }

    private warn(message: string): void {
        if (this.debug) {
            console.warn(`[PanicControl] ${message}`);
        }
    }

    /** Called when the connection to the server is established. Returns the unsubscribe function. */
    onConnect(callback: () => void): () => void {
        return this.channel.on('connect', () => callback());
    }

    /** Called when the connection to the server is lost. Returns the unsubscribe function. */
    onDisconnect(callback: (reason: string) => void): () => void {
        return this.channel.on('disconnect', (reason: string) => callback(reason));
    }

    /**
     * Called with every message this console sends and receives, and with connection changes.
     * For debugging tools, such as the developer mode message log: games should use the typed
     * methods. Returns the unsubscribe function.
     */
    onTraffic(callback: (entry: TrafficEntry) => void): () => void {
        return this.channel.onTraffic(callback);
    }

    /**
     * Measures the round trip time in milliseconds between this screen and one player's phone
     * (screen, server, phone, server, screen). The phone answers automatically. The delay
     * between a press and the screen is about half of it.
     * Rejects with a `PanicControlError`: `TIMEOUT` when nothing comes back within `timeoutMs`,
     * or the server error code (`NOT_IN_ROOM`, `NOT_CONSOLE`, `INVALID_PAYLOAD`,
     * `PLAYER_NOT_FOUND`, `PLAYER_DISCONNECTED`), `BAD_RESPONSE` for a malformed answer, or
     * `DISCONNECTED` when `disconnect()` was called (before or during the measure).
     */
    async measureLatency(playerId: string, timeoutMs = 2000): Promise<number> {
        this.assertConnected();
        const pingId = this.nextPingId++;
        const startedAt = performance.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const pong = new Promise<number>((resolve, reject) => {
            this.pendingPings.set(pingId, { playerId, startedAt, resolve });
            timer = setTimeout(() => {
                reject(new PanicControlError('TIMEOUT', `No answer from player ${playerId}`));
            }, timeoutMs);
        });
        pong.catch(() => {});

        try {
            return await this.cancellable(
                this.channel
                    .request(ServerEvents.PING_PLAYER, { playerId, pingId }, timeoutMs)
                    .then(() => pong),
            );
        } finally {
            clearTimeout(timer);
            this.pendingPings.delete(pingId);
        }
    }

    /**
     * Measures the round trip time in milliseconds between this screen and the server.
     * Rejects with a `PanicControlError`: `TIMEOUT` when the server does not answer in time, or
     * `DISCONNECTED` when `disconnect()` was called (before or during the measure).
     */
    async measureServerLatency(timeoutMs = 2000): Promise<number> {
        this.assertConnected();
        const startedAt = performance.now();
        await this.cancellable(this.channel.request(ServerEvents.PING_SERVER, {}, timeoutMs));

        return performance.now() - startedAt;
    }

    /**
     * Closes the connection to the server. Latency measures still waiting for an answer reject
     * at once with a `PanicControlError` `DISCONNECTED`, and so do the ones started afterwards.
     */
    disconnect(): void {
        this.disconnected = true;
        const error = new PanicControlError('DISCONNECTED', 'The SDK was disconnected');
        for (const cancel of [...this.cancels]) {
            cancel(error);
        }
        this.cancels.clear();
        this.channel.disconnect();
    }

    private assertConnected(): void {
        if (this.disconnected) {
            throw new PanicControlError('DISCONNECTED', 'The SDK was disconnected');
        }
    }

    private cancellable<T>(work: Promise<T>): Promise<T> {
        let cancel: (error: PanicControlError) => void = () => {};
        const cancelled = new Promise<never>((_, reject) => {
            cancel = reject;
        });
        this.cancels.add(cancel);

        return Promise.race([work, cancelled]).finally(() => this.cancels.delete(cancel));
    }

    /**
     * Creates a room and resolves with its code.
     * Rejects when the server answers with an error or does not answer within 5 seconds.
     */
    async createRoom(): Promise<string> {
        const data = await this.channel.waitFor<{ roomCode: string }>(
            ClientEvents.ROOM_CREATED,
            () => this.channel.emit(ServerEvents.CREATE_ROOM),
            'Timed out while creating the room.',
        );

        this.roomCode = data.roomCode;

        return data.roomCode;
    }

    /**
     * Takes back a room after the screen was reloaded, within the server grace time.
     * Rejects when the room is unknown, already has a console, or after 5 seconds.
     */
    async reconnectToRoom(roomCode: string): Promise<string> {
        const data = await this.channel.waitFor<{ roomCode: string }>(
            ClientEvents.RECONNECTED_TO_ROOM,
            () => this.channel.emit(ServerEvents.RECONNECT_TO_ROOM, roomCode),
            'Timed out while reconnecting to the room.',
        );

        this.roomCode = data.roomCode;

        return data.roomCode;
    }

    /**
     * Called with the room code when this console took its room back.
     * Returns the unsubscribe function.
     */
    onReconnectedToRoom(callback: (roomCode: string) => void): () => void {
        return this.channel.on(ClientEvents.RECONNECTED_TO_ROOM, (data: { roomCode: string }) =>
            callback(data.roomCode),
        );
    }

    /** Called with the full player list each time it changes. Returns the unsubscribe function. */
    onUpdatePlayers(callback: (players: PlayerListInfo[]) => void): () => void {
        return this.channel.on(ClientEvents.UPDATE_PLAYERS, (players: PlayerListInfo[]) =>
            callback(players),
        );
    }

    /** Called when a player loses the connection (they may still come back). */
    onDisconnectedUser(callback: (playerId: string) => void): () => void {
        return this.channel.on(ClientEvents.DISCONNECTED_USER, (data: { playerId: string }) =>
            callback(data.playerId),
        );
    }

    /** Called when the room is closed by the server. Returns the unsubscribe function. */
    onRoomClosed(callback: (message: string) => void): () => void {
        return this.channel.on(ClientEvents.ROOM_CLOSED, (data: { message: string }) =>
            callback(data.message),
        );
    }

    /** Called with the games list, when the room is created and when it is taken back. */
    onCatalogue(callback: (state: CatalogueState) => void): () => void {
        return this.channel.on(ClientEvents.CATALOGUE, (state: CatalogueState) =>
            callback(resolveCatalogueUrls(state, this.serverUrl)),
        );
    }

    /** Called when the host moves the selection in the catalogue. */
    onCatalogueSelection(callback: (selectedGame: GameInfo | null) => void): () => void {
        return this.channel.on(
            ClientEvents.CATALOGUE_SELECTION,
            (data: { selectedGame: GameInfo | null }) =>
                callback(resolveOptionalGameUrl(data.selectedGame, this.serverUrl)),
        );
    }

    /** Called when the host starts the selected game. */
    onGameStarted(callback: (game: GameInfo) => void): () => void {
        return this.channel.on(ClientEvents.GAME_STARTED, (game: GameInfo) =>
            callback(resolveGameUrl(game, this.serverUrl)),
        );
    }

    /**
     * Stops the running game and sends the room back to the lobby. Console only: from inside a game
     * iframe (`PostMessageChannel`) the platform refuses it with `NOT_ALLOWED`. Rejects with
     * `NO_GAME_RUNNING` when no game runs.
     *
     * @param reason Why the game stops; `'stopped'` (default) is a normal stop.
     */
    stopGame(reason: GameStopReason = 'stopped'): Promise<void> {
        return this.channel.request(ServerEvents.STOP_GAME, { reason } satisfies StopGamePayload);
    }

    /**
     * Called when the game is stopped and the room goes back to the lobby, with why it stopped
     * (`'stopped'`, `'crashed'` or `'timeout'`).
     */
    onGameStopped(callback: (reason: GameStopReason) => void): () => void {
        return this.channel.on(ClientEvents.GAME_STOPPED, (payload?: unknown) =>
            callback(readStopReason(payload)),
        );
    }

    /**
     * Called each time a player sends an action of this type.
     * The player identity comes from the server, a controller cannot pretend to be another one.
     */
    onAction<K extends EventKey<A>>(
        type: K,
        callback: (playerId: string, data: A[K]) => void,
    ): () => void {
        return this.channel.on(
            ClientEvents.PLAYER_ACTION,
            (action: { playerId: string; type: string; data: A[K] }) => {
                if (action.type === type) {
                    callback(action.playerId, action.data);
                }
            },
        );
    }

    /**
     * Called with every action any player sends, whatever its type (the platform uses it to relay
     * actions to a game iframe; games usually prefer `onAction`). The player identity comes from
     * the server. Returns the unsubscribe function.
     */
    onAnyAction(callback: (playerId: string, type: string, data: unknown) => void): () => void {
        return this.channel.on(
            ClientEvents.PLAYER_ACTION,
            (action: { playerId: string; type: string; data?: unknown }) =>
                callback(action.playerId, action.type, action.data),
        );
    }

    /** Sends a message to every controller. Only accepted while a game is running. */
    broadcast<K extends EventKey<M>>(type: K, ...data: DataArgs<M[K]>): void {
        this.channel.emit(ServerEvents.BROADCAST_MESSAGE, messagePayload(type, data));
    }

    /**
     * Sends a message to one controller.
     * Rejects with a `PanicControlError` (`NO_GAME_RUNNING`, `PLAYER_NOT_FOUND`,
     * `PLAYER_DISCONNECTED`, `INVALID_PAYLOAD`).
     */
    sendToPlayer<K extends EventKey<M>>(
        playerId: string,
        type: K,
        ...data: DataArgs<M[K]>
    ): Promise<void> {
        return this.channel.request(ServerEvents.SEND_PRIVATE_MESSAGE, {
            playerId,
            ...messagePayload(type, data),
        });
    }

    /**
     * Gives a player a secret role (or `null` to remove it), 1 to 50 characters.
     * The role is sent to that player only: never display it to everyone.
     * Rejects with a `PanicControlError`. Roles are cleared when a game starts or stops.
     */
    setPlayerRole(playerId: string, role: string | null): Promise<void> {
        return this.channel.request(ServerEvents.SET_PLAYER_ROLE, { playerId, role });
    }

    /**
     * Sets the short status of a player (or `null`), 1 to 50 characters.
     * Rejects with a `PanicControlError`. Statuses are cleared when a game starts or stops.
     */
    setPlayerStatus(playerId: string, status: string | null): Promise<void> {
        return this.channel.request(ServerEvents.SET_PLAYER_STATUS, { playerId, status });
    }

    /**
     * Sets the controller layout shown on the phones. Every component type must be listed in the
     * manifest `controllerComponents`. Without `playerId`, it replaces everybody's layout (also
     * the per-player ones) and applies to players who join later; with `playerId`, only that
     * player's layout changes. Rejects with a `PanicControlError` (`NOT_CONSOLE`, `NOT_IN_ROOM`,
     * `NO_GAME_RUNNING`, `INVALID_PAYLOAD`, `COMPONENT_NOT_ALLOWED`, `PLAYER_NOT_FOUND`).
     * The layout is cleared when a game starts or stops.
     */
    setControllerLayout(layout: ControllerLayout, playerId?: string): Promise<void> {
        return this.channel.request(
            ServerEvents.SET_CONTROLLER_LAYOUT,
            playerId === undefined ? { layout } : { layout, playerId },
        );
    }
}

function messagePayload(type: string, data: unknown[]): { type: string; data?: unknown } {
    return data[0] === undefined ? { type } : { type, data: data[0] };
}
