import { io } from 'socket.io-client';
import {
    isCatalogueFocus,
    type CatalogueCommand,
    type CatalogueFocus,
    type CatalogueSelectionEvent,
} from 'common/catalogue';
import { ClientEvents, ServerEvents } from 'common/events';
import {
    type ControllerLayout,
    type Direction,
    parseControllerLayout,
} from 'common/controllerLayout';
import type { GameInfo } from 'common/gameManifest';
import type { Channel } from '../channels/channel.js';
import { SocketChannel } from '../channels/socketChannel.js';
import { BaseSDK } from '../shared/baseSDK.js';
import { resolveOptionalGameUrl } from '../shared/gameUrls.js';
import { messagePayload } from '../shared/messagePayload.js';
import type { DataArgs, EventKey, MessageMap } from '../shared/shared.types.js';
import type { ControllerSDKOptions, MessageMeta, PlayerState } from './controller.types.js';

function createChannel(options: ControllerSDKOptions): Channel {
    if (options.serverUrl !== undefined) {
        if (options.token !== undefined && options.token !== '') {
            return new SocketChannel(io(options.serverUrl, { auth: { token: options.token } }));
        }

        return new SocketChannel(io(options.serverUrl));
    }
    if (options.channel === undefined) {
        throw new Error('ControllerSDK needs either serverUrl or channel');
    }

    return options.channel;
}

/**
 * Phone side of a game: joins a room, sends the player's actions and receives what the screen
 * tells this player.
 *
 * @typeParam A Actions this controller sends, as `{ eventName: dataType }` (`void` for no data).
 * @typeParam M Messages the screen sends, same shape.
 */
export class ControllerSDK<
    A extends object = MessageMap,
    M extends object = MessageMap,
> extends BaseSDK {
    private host = false;
    private currentSelectedGame: GameInfo | null = null;
    private currentFocus: CatalogueFocus = 'game';
    private currentRole: string | null = null;
    private currentStatus: string | null = null;
    private currentLayout: ControllerLayout | null = null;

    /** Code of the joined room, `null` before joining. */
    public roomCode: string | null = null;
    /** Identity of this player, to keep to reconnect later. `null` before joining. */
    public playerId: string | null = null;

    constructor(options: ControllerSDKOptions) {
        super(createChannel(options), options.serverUrl, options.debug ?? false, 'controller');
        if (options.playerId) {
            this.playerId = options.playerId;
        }

        this.channel.on(ClientEvents.playerJoined, (data: { isHost: boolean }) => {
            this.host = data.isHost;
        });
        this.channel.on(ClientEvents.promoteToHost, () => {
            this.host = true;
        });
        this.channel.on(ClientEvents.catalogueSelection, (data: CatalogueSelectionEvent) => {
            this.currentSelectedGame = resolveOptionalGameUrl(data.selectedGame, this.serverUrl);
            this.currentFocus = isCatalogueFocus(data.focus) ? data.focus : 'game';
        });
        this.channel.on(ClientEvents.gameStarted, () => this.resetGameState());
        this.channel.on(ClientEvents.gameStopped, () => this.resetGameState());
        this.channel.on(ClientEvents.controllerLayout, (data: { layout?: unknown }) => {
            const layout = parseControllerLayout(data?.layout);
            if (layout !== null) {
                this.currentLayout = layout;
            }
        });
        this.channel.on(ClientEvents.latencyPing, (data: { pingId?: unknown }) => {
            if (typeof data?.pingId === 'number') {
                this.channel.emit(ServerEvents.answerPing, { pingId: data.pingId });
            }
        });
        this.channel.on(ClientEvents.playerState, (state: PlayerState) => {
            this.currentRole = state.role;
            this.currentStatus = state.status;
        });
    }

    /** Whether this player is the host, who drives the catalogue and starts the game. */
    get isHost(): boolean {
        return this.host;
    }

    /** The game highlighted in the catalogue, `null` when there is none. */
    get selectedGame(): GameInfo | null {
        return this.currentSelectedGame;
    }

    /** Element of the selected card the host points at; `game` means OK starts it. */
    get catalogueFocus(): CatalogueFocus {
        return this.currentFocus;
    }

    /** Secret role given by the game, `null` when there is none. */
    get role(): string | null {
        return this.currentRole;
    }

    /** Short status given by the game, `null` when there is none. */
    get status(): string | null {
        return this.currentStatus;
    }

    /** Controller layout set by the screen for this player, `null` when there is none. */
    get controllerLayout(): ControllerLayout | null {
        return this.currentLayout;
    }

    private resetGameState(): void {
        this.currentFocus = 'game';
        this.currentRole = null;
        this.currentStatus = null;
        this.currentLayout = null;
    }

    /**
     * Joins a room and resolves with the player ID.
     * Rejects when the room is unknown or full, the name is refused, or after 5 seconds.
     */
    joinRoom(roomCode: string, playerName: string): Promise<string> {
        return this.enterRoom(roomCode, 'Timed out while joining the room.', playerName);
    }

    /** Takes back one's place in a room with the ID received earlier, within the grace time. */
    reconnectToRoom(roomCode: string, playerName: string, playerId: string): Promise<string> {
        return this.enterRoom(
            roomCode,
            'Timed out while reconnecting to the room.',
            playerName,
            playerId,
        );
    }

    private async enterRoom(
        roomCode: string,
        timeoutMessage: string,
        ...joinArgs: [playerName: string, playerId?: string]
    ): Promise<string> {
        const data = await this.channel.waitFor<{ playerId: string }>(
            ClientEvents.playerJoined,
            () => this.channel.emit(ServerEvents.joinRoom, roomCode, ...joinArgs),
            timeoutMessage,
        );
        this.roomCode = roomCode;
        this.playerId = data.playerId;

        return data.playerId;
    }

    /** Called when this player becomes host after the previous host left. */
    onPromoteToHost(callback: () => void): () => void {
        return this.channel.on(ClientEvents.promoteToHost, () => callback());
    }

    /** Called when the console loses its connection. Returns the unsubscribe function. */
    onConsoleDisconnected(callback: (message: string) => void): () => void {
        return this.channel.on(ClientEvents.consoleDisconnected, (data: { message: string }) =>
            callback(data.message),
        );
    }

    /** Called when the console is back. Returns the unsubscribe function. */
    onConsoleReconnected(callback: (message: string) => void): () => void {
        return this.channel.on(ClientEvents.consoleReconnected, (data: { message: string }) =>
            callback(data.message),
        );
    }

    /**
     * Moves the catalogue selection. Host only: the server ignores it from anyone else,
     * and outside the lobby. Left and right change the game, up and down move the focus inside
     * its card (see `catalogueFocus`).
     */
    navigateCatalogue(direction: Direction): void {
        this.channel.emit(ServerEvents.navigateCatalogue, { direction });
    }

    /**
     * Asks the console to activate (`activate`) the focused element of the selected card, such
     * as opening its leaderboard, or to close what is open (`back`). Host only, in the lobby;
     * the server ignores it otherwise. To start the game, use `startGame`.
     */
    sendCatalogueCommand(command: CatalogueCommand): void {
        this.channel.emit(ServerEvents.catalogueCommand, { command });
    }

    /**
     * Starts the selected game. Host only.
     * Rejects with a `PanicControlError`: `NOT_HOST`, `NO_GAME_SELECTED`, `GAME_ALREADY_RUNNING`,
     * `NOT_ENOUGH_PLAYERS` or `TOO_MANY_PLAYERS`.
     */
    startGame(): Promise<void> {
        return this.channel.request(ServerEvents.startGame);
    }

    /** Stops the running game. Host only. Rejects with `NOT_HOST` or `NO_GAME_RUNNING`. */
    stopGame(): Promise<void> {
        return this.channel.request(ServerEvents.stopGame);
    }

    /** Called when the screen changes this player's role or status, and on (re)joining. */
    onPlayerStateChanged(callback: (state: PlayerState) => void): () => void {
        return this.channel.on(ClientEvents.playerState, (state: PlayerState) =>
            callback({ role: state.role, status: state.status }),
        );
    }

    /**
     * Called when the screen sets or changes this player's controller layout, and on
     * (re)joining while a game runs. Only called with a valid layout. Returns the unsubscribe
     * function.
     */
    onControllerLayout(callback: (layout: ControllerLayout) => void): () => void {
        return this.channel.on(ClientEvents.controllerLayout, (data: { layout?: unknown }) => {
            const layout = parseControllerLayout(data?.layout);
            if (layout !== null) {
                callback(layout);
            }
        });
    }

    /** Sends an action to the screen. Only relayed while a game is running. */
    sendAction<K extends EventKey<A>>(type: K, ...data: DataArgs<A[K]>): void {
        this.channel.emit(ServerEvents.sendAction, messagePayload(type, data));
    }

    /** Called with each message of this type, broadcast or sent to this player only. */
    onMessage<K extends EventKey<M>>(
        type: K,
        callback: (data: M[K], meta: MessageMeta) => void,
    ): () => void {
        return this.channel.on(
            ClientEvents.gameMessage,
            (message: { type: string; data: M[K]; isPrivate: boolean }) => {
                if (message.type === type) {
                    callback(message.data, { isPrivate: message.isPrivate });
                }
            },
        );
    }
}
