import type { Channel } from './channel.js';

/** Where a message went, seen from this SDK: received, sent, or a change of the connection. */
export type TrafficDirection = 'in' | 'out' | 'system';

/** One message exchanged with the server, for debugging tools. */
export interface TrafficEntry {
    direction: TrafficDirection;
    /**
     * Socket event name, such as `send_action` or `game_message`.
     * An answer to a request is `<event> (ack)`, a request without answer `<event> (timeout)`.
     * `connect`, `disconnect` and `connect_error` are `system` entries.
     */
    event: string;
    /** The event's argument, an array when there are several, `undefined` when there is none. */
    data: unknown;
    /** `Date.now()` when the message went through the SDK. */
    time: number;
}

/**
 * How the SDK reaches the platform: a server URL (the SDK opens a Socket.IO connection) or a
 * ready-made `Channel`. Exactly one of the two. `disconnect()` on the SDK also closes a provided
 * channel.
 */
export type TransportOptions =
    | {
          /** URL of the PanicControl server. */
          serverUrl: string;
          channel?: never;
      }
    | {
          /** Transport to use instead of opening a socket. */
          channel: Channel;
          serverUrl?: never;
      };
