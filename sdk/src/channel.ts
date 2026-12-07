import type { TrafficEntry } from './Types/sharedTypes.js';

/**
 * How the SDK talks to the platform: every message ConsoleSDK and ControllerSDK exchange goes
 * through a channel, so the transport can be swapped without changing their public API.
 *
 * Connection contract: an implementation fires `'connect'` (no argument) and `'disconnect'`
 * (the reason, a string) to the listeners registered with `on()`.
 */
export interface Channel {
    /** Identifier of the connection, `undefined` while not connected. */
    readonly id: string | undefined;

    /** Sends an event with its arguments, without waiting for an answer. */
    emit(event: string, ...args: unknown[]): void;

    /** Listens to an event from the platform. Returns the unsubscribe function. */
    on<T extends unknown[]>(event: string, handler: (...args: T) => void): () => void;

    /**
     * Sends an event and waits for an acknowledgement. Resolves on an `ok` answer, rejects with a
     * `PanicControlError` otherwise (server error code, `TIMEOUT`, `BAD_RESPONSE`).
     */
    request(event: string, payload?: unknown, timeoutMs?: number): Promise<void>;

    /**
     * Calls `send`, then waits for `successEvent`. Resolves with its data, rejects with a
     * plain `Error` whose message is the one of the platform's error event, or `timeoutMessage`
     * when nothing comes back in time.
     */
    waitFor<T>(successEvent: string, send: () => void, timeoutMessage: string): Promise<T>;

    /**
     * Calls the listener with every message sent and received, and with connection changes.
     * Returns the unsubscribe function.
     */
    onTraffic(listener: (entry: TrafficEntry) => void): () => void;

    /** Closes the connection. */
    disconnect(): void;
}
