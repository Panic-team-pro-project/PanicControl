import type { TransportOptions } from './sharedTypes.js';

/** Options of `ControllerSDK`: a transport (`serverUrl` or `channel`), `playerId` and `debug`. */
export type ControllerSDKOptions = TransportOptions & {
    /** Identity kept from a previous session, to find one's place again after a reload. */
    playerId?: string;
    /** Logs connection events to the browser console. Off by default. */
    debug?: boolean;
};
