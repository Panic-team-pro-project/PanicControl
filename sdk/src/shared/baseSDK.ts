import {
    isCatalogueFocus,
    type CatalogueFocus,
    type CatalogueSelectionEvent,
} from 'common/catalogue';
import { ClientEvents } from 'common/events';
import type { GameInfo } from 'common/gameManifest';
import type { GameStopReason } from 'common/gameStop';
import type { Channel } from '../channels/channel.js';
import type { TrafficEntry } from '../channels/channel.types.js';
import { readStopReason } from './gameStop.js';
import { resolveGameUrl, resolveOptionalGameUrl } from './gameUrls.js';
import { createSdkLogger, type SdkLogger } from './sdkLogger.js';

/**
 * What the screen and phone SDKs share: the channel, connection events, the running game and the
 * catalogue selection.
 */
export abstract class BaseSDK {
    protected readonly channel: Channel;
    protected readonly serverUrl: string | undefined;
    protected readonly logger: SdkLogger;
    private currentGame: GameInfo | null = null;

    protected constructor(
        channel: Channel,
        serverUrl: string | undefined,
        debug: boolean,
        side: 'console' | 'controller',
    ) {
        this.channel = channel;
        this.serverUrl = serverUrl;
        this.logger = createSdkLogger(debug);

        this.channel.on('connect', () => {
            this.logger.log(`${side} connected (id: ${this.channel.id})`);
        });
        this.channel.on('disconnect', (reason: string) => {
            this.logger.warn(`${side} disconnected: ${reason}`);
        });
        this.channel.on(ClientEvents.gameStarted, (game: GameInfo) => {
            this.currentGame = resolveGameUrl(game, this.serverUrl);
        });
        this.channel.on(ClientEvents.gameStopped, () => {
            this.currentGame = null;
        });
    }

    /** The game currently running in the room, `null` in the lobby. */
    get game(): GameInfo | null {
        return this.currentGame;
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
     * Called with every message this SDK sends and receives, and with connection changes.
     * For debugging tools, such as the developer mode message log: games should use the typed
     * methods. Returns the unsubscribe function.
     */
    onTraffic(callback: (entry: TrafficEntry) => void): () => void {
        return this.channel.onTraffic(callback);
    }

    /**
     * Called when the highlighted game of the catalogue changes, or the host moves the focus
     * inside its card (`focus`: `game`, `achievements`, `favorite` or `leaderboard`).
     */
    onCatalogueSelection(
        callback: (selectedGame: GameInfo | null, focus: CatalogueFocus) => void,
    ): () => void {
        return this.channel.on(ClientEvents.catalogueSelection, (data: CatalogueSelectionEvent) =>
            callback(
                resolveOptionalGameUrl(data.selectedGame, this.serverUrl),
                isCatalogueFocus(data.focus) ? data.focus : 'game',
            ),
        );
    }

    /** Called when a game starts (also when joining or coming back while one is running). */
    onGameStarted(callback: (game: GameInfo) => void): () => void {
        return this.channel.on(ClientEvents.gameStarted, (game: GameInfo) =>
            callback(resolveGameUrl(game, this.serverUrl)),
        );
    }

    /**
     * Called when the game is stopped and the room goes back to the lobby, with why it stopped
     * (`'stopped'`, `'crashed'` or `'timeout'`).
     */
    onGameStopped(callback: (reason: GameStopReason) => void): () => void {
        return this.channel.on(ClientEvents.gameStopped, (payload?: unknown) =>
            callback(readStopReason(payload)),
        );
    }

    /** Closes the connection to the server. */
    disconnect(): void {
        this.channel.disconnect();
    }
}
