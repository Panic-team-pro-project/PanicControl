import type { TransportOptions } from '../channels/channel.types.js';

/** Options of `ControllerSDK`: a transport (`serverUrl` or `channel`), `playerId` and `debug`. */
export type ControllerSDKOptions = TransportOptions & {
    /** Identity kept from a previous session, to find one's place again after a reload. */
    playerId?: string;
    /** Logs connection events to the browser console. Off by default. */
    debug?: boolean;
    /** Account session token sent in the Socket.IO handshake. Omit it to join as a guest. Ignored when `channel` is given. */
    token?: string;
};

/** What the screen decided about one player. Both are `null` until the game sets them. */
export interface PlayerState {
    role: string | null;
    status: string | null;
}

/** Information about how a message reached the controller. */
export interface MessageMeta {
    /** `true` when the message was sent to this player only, `false` when broadcast. */
    isPrivate: boolean;
}
