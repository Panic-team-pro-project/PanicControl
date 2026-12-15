import type { PlayerInfo } from 'common/players';
import type { TransportOptions } from '../channels/channel.types.js';

/** A player of the console's player list. */
export type PlayerListInfo = PlayerInfo;

/**
 * Options of `ConsoleSDK`: a transport (`serverUrl` or `channel`) and `debug`. Without a transport,
 * the SDK runs inside a game iframe and talks to the platform page through `postMessage`.
 */
export type ConsoleSDKOptions = (TransportOptions | { serverUrl?: never; channel?: never }) & {
    /** Logs connection events to the browser console. Off by default. */
    debug?: boolean;
};
