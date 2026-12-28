import { ClientEvents, ServerEvents } from 'common/events';
import type { ControllerLayout } from 'common/controllerLayout';
import type { GameInfo } from 'common/gameManifest';
import type { EndGamePayload } from 'common/gameResults';
import type { GameStopReason, StopGamePayload } from 'common/gameStop';
import { selectChannel, type SocketFactory } from '../channels/channelFactory.js';
import { BaseSDK } from '../shared/baseSDK.js';
import { resolveCatalogueUrls } from '../shared/gameUrls.js';
import { messagePayload } from '../shared/messagePayload.js';
import type { CatalogueState, DataArgs, EventKey, MessageMap } from '../shared/shared.types.js';
import type { ConsoleSDKOptions, PlayerListInfo } from './console.types.js';
import { LatencyMeter } from './latencyMeter.js';

/**
 * Screen side of a game: creates the room, sees the players, receives their actions and talks
 * back to their phones.
 *
 * @typeParam A Actions the controllers send, as `{ eventName: dataType }` (`void` for no data).
 * @typeParam M Messages the screen sends to the controllers, same shape.
 */
export class ConsoleSDKCore<
    A extends object = MessageMap,
    M extends object = MessageMap,
> extends BaseSDK {
    private readonly latency: LatencyMeter;
    private currentCatalogue: CatalogueState | null = null;

    public roomCode: string | null = null;

    constructor(options: ConsoleSDKOptions = {}, socketFactory: SocketFactory | null = null) {
        super(
            selectChannel(options, socketFactory),
            options.channel === undefined ? options.serverUrl : undefined,
            options.debug ?? false,
            'console',
        );
        this.latency = new LatencyMeter(this.channel);

        this.channel.on(ClientEvents.catalogue, (state: CatalogueState) => {
            this.currentCatalogue = resolveCatalogueUrls(state, this.serverUrl);
        });
        this.channel.on(
            ClientEvents.catalogueSelection,
            (data: { selectedGame: GameInfo | null }) => {
                if (this.currentCatalogue) {
                    this.currentCatalogue = {
                        ...this.currentCatalogue,
                        selectedGameId: data.selectedGame?.id ?? null,
                    };
                }
            },
        );
    }

    /** The games available and the one selected, `null` until the server sent them. */
    get catalogue(): CatalogueState | null {
        return this.currentCatalogue;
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
    measureLatency(playerId: string, timeoutMs = 2000): Promise<number> {
        return this.latency.measurePlayer(playerId, timeoutMs);
    }

    /**
     * Measures the round trip time in milliseconds between this screen and the server.
     * Rejects with a `PanicControlError`: `TIMEOUT` when the server does not answer in time, or
     * `DISCONNECTED` when `disconnect()` was called (before or during the measure).
     */
    measureServerLatency(timeoutMs = 2000): Promise<number> {
        return this.latency.measureServer(timeoutMs);
    }

    /**
     * Closes the connection to the server. Latency measures still waiting for an answer reject
     * at once with a `PanicControlError` `DISCONNECTED`, and so do the ones started afterwards.
     */
    override disconnect(): void {
        this.latency.cancelAll();
        super.disconnect();
    }

    /**
     * Creates a room and resolves with its code.
     * Rejects when the server answers with an error or does not answer within 5 seconds.
     */
    createRoom(): Promise<string> {
        return this.openRoom(
            ClientEvents.roomCreated,
            () => this.channel.emit(ServerEvents.createRoom),
            'Timed out while creating the room.',
        );
    }

    /**
     * Takes back a room after the screen was reloaded, within the server grace time.
     * Rejects when the room is unknown, already has a console, or after 5 seconds.
     */
    reconnectToRoom(roomCode: string): Promise<string> {
        return this.openRoom(
            ClientEvents.reconnectedToRoom,
            () => this.channel.emit(ServerEvents.reconnectToRoom, roomCode),
            'Timed out while reconnecting to the room.',
        );
    }

    private async openRoom(
        successEvent: string,
        send: () => void,
        timeoutMessage: string,
    ): Promise<string> {
        const data = await this.channel.waitFor<{ roomCode: string }>(
            successEvent,
            send,
            timeoutMessage,
        );
        this.roomCode = data.roomCode;

        return data.roomCode;
    }

    /**
     * Called with the room code when this console took its room back.
     * Returns the unsubscribe function.
     */
    onReconnectedToRoom(callback: (roomCode: string) => void): () => void {
        return this.channel.on(ClientEvents.reconnectedToRoom, (data: { roomCode: string }) =>
            callback(data.roomCode),
        );
    }

    /** Called with the full player list each time it changes. Returns the unsubscribe function. */
    onUpdatePlayers(callback: (players: PlayerListInfo[]) => void): () => void {
        return this.channel.on(ClientEvents.updatePlayers, (players: PlayerListInfo[]) =>
            callback(players),
        );
    }

    /** Called when a player loses the connection (they may still come back). */
    onDisconnectedUser(callback: (playerId: string) => void): () => void {
        return this.channel.on(ClientEvents.disconnectedUser, (data: { playerId: string }) =>
            callback(data.playerId),
        );
    }

    /** Called when the room is closed by the server. Returns the unsubscribe function. */
    onRoomClosed(callback: (message: string) => void): () => void {
        return this.channel.on(ClientEvents.roomClosed, (data: { message: string }) =>
            callback(data.message),
        );
    }

    /** Called with the games list, when the room is created and when it is taken back. */
    onCatalogue(callback: (state: CatalogueState) => void): () => void {
        return this.channel.on(ClientEvents.catalogue, (state: CatalogueState) =>
            callback(resolveCatalogueUrls(state, this.serverUrl)),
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
        return this.channel.request(ServerEvents.stopGame, { reason } satisfies StopGamePayload);
    }

    /**
     * Reports the results of the match. History and stats are recorded for signed-in players
     * only; the game keeps running (no phase change) and can call this once per match. Console
     * only: from inside a game iframe it goes through the platform bridge. Rejects with a
     * `PanicControlError` (`NOT_IN_ROOM`, `NOT_CONSOLE`, `NO_GAME_RUNNING`, `INVALID_PAYLOAD`
     * for a bad shape, a non-finite score or a duplicate `playerId`, `PLAYER_NOT_FOUND`).
     */
    endGame(payload: EndGamePayload): Promise<void> {
        return this.channel.request(ServerEvents.endGame, payload);
    }

    /**
     * Unlocks an achievement for a player. Console only, during a running game; the achievement
     * must be declared in the manifest `achievements`. It is stored once on the player's account
     * and accepted without effect for a guest. Rejects with a `PanicControlError` (`NOT_IN_ROOM`,
     * `NOT_CONSOLE`, `NO_GAME_RUNNING`, `INVALID_PAYLOAD`, `PLAYER_NOT_FOUND`,
     * `UNKNOWN_ACHIEVEMENT`).
     */
    unlockAchievement(playerId: string, achievementId: string): Promise<void> {
        return this.channel.request(ServerEvents.unlockAchievement, { playerId, achievementId });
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
            ClientEvents.playerAction,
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
            ClientEvents.playerAction,
            (action: { playerId: string; type: string; data?: unknown }) =>
                callback(action.playerId, action.type, action.data),
        );
    }

    /** Sends a message to every controller. Only accepted while a game is running. */
    broadcast<K extends EventKey<M>>(type: K, ...data: DataArgs<M[K]>): void {
        this.channel.emit(ServerEvents.broadcastMessage, messagePayload(type, data));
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
        return this.channel.request(ServerEvents.sendPrivateMessage, {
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
        return this.channel.request(ServerEvents.setPlayerRole, { playerId, role });
    }

    /**
     * Sets the short status of a player (or `null`), 1 to 50 characters.
     * Rejects with a `PanicControlError`. Statuses are cleared when a game starts or stops.
     */
    setPlayerStatus(playerId: string, status: string | null): Promise<void> {
        return this.channel.request(ServerEvents.setPlayerStatus, { playerId, status });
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
            ServerEvents.setControllerLayout,
            playerId === undefined ? { layout } : { layout, playerId },
        );
    }
}
