import type { TransportOptions } from './sharedTypes.js';

export interface PlayerListInfo {
    name: string;
    playerId: string;
    isConnected: boolean;
    isHost: boolean;
    /** Secret of the player, set by the game. Private to the player and the screen: never display it to everyone. */
    role: string | null;
    /** Short state of the player (alive, ready...), set by the game. */
    status: string | null;
}

/**
 * Options of `ConsoleSDK`: a transport (`serverUrl` or `channel`) and `debug`. Without a transport,
 * the SDK runs inside a game iframe and talks to the platform page through `postMessage`.
 */
export type ConsoleSDKOptions = (TransportOptions | { serverUrl?: never; channel?: never }) & {
    /** Logs connection events to the browser console. Off by default. */
    debug?: boolean;
};
