import type { Socket } from 'socket.io-client';
import eventsCodes from 'common';
import type { ErrorCode } from 'common';
import { PanicControlError } from './errors.js';
import type { TrafficDirection, TrafficEntry } from './Types/sharedTypes.js';

const { ClientEvents, ErrorCodes, ServerEvents } = eventsCodes;

const LATENCY_EVENTS = new Set<string>([
    ServerEvents.PING_SERVER,
    ServerEvents.PING_PLAYER,
    ServerEvents.ANSWER_PING,
    ClientEvents.LATENCY_PING,
    ClientEvents.LATENCY_PONG,
]);

const REQUEST_TIMEOUT_MS = 5000;

/** Most `onTraffic` entries reported per second and per SDK. */
export const MAX_RECORDS_PER_SECOND = 100;
const RECORD_WINDOW_MS = 1000;

type TrafficListener = (entry: TrafficEntry) => void;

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

export class SocketChannel implements Channel {
    private readonly socket: Socket;
    private readonly trafficListeners = new Set<TrafficListener>();
    private stopWatching: (() => void) | null = null;
    private recordWindowStart = 0;
    private recordsInWindow = 0;

    constructor(socket: Socket) {
        this.socket = socket;
    }

    get id(): string | undefined {
        return this.socket.id;
    }

    disconnect(): void {
        this.socket.disconnect();
    }

    emit(event: string, ...args: unknown[]): void {
        this.record('out', event, args);
        this.socket.emit(event, ...args);
    }

    // Listen to a server event. Returns a function removing this listener.
    on<T extends unknown[]>(event: string, handler: (...args: T) => void): () => void {
        this.socket.on(event, handler);

        return () => {
            this.socket.off(event, handler);
        };
    }

    // Emits an event and waits for an acknowledgement.
    async request(
        event: string,
        payload: unknown = {},
        timeoutMs: number = REQUEST_TIMEOUT_MS,
    ): Promise<void> {
        let response: unknown;

        this.record('out', event, [payload]);
        try {
            response = await this.socket.timeout(timeoutMs).emitWithAck(event, payload);
        } catch {
            if (!LATENCY_EVENTS.has(event)) {
                this.record('system', `${event} (timeout)`, []);
            }
            throw new PanicControlError('TIMEOUT', `No answer from the server for "${event}"`);
        }

        if (!LATENCY_EVENTS.has(event)) {
            this.record('in', `${event} (ack)`, [response]);
        }
        if (!isRecord(response)) {
            throw new PanicControlError('BAD_RESPONSE', `Malformed answer for "${event}"`);
        }

        if (response.ok === true) {
            return;
        }

        const error = response.error;
        if (response.ok === false && isRecord(error) && isErrorCode(error.code)) {
            const message = typeof error.message === 'string' ? error.message : error.code;
            throw new PanicControlError(error.code, message);
        }
        throw new PanicControlError('BAD_RESPONSE', `Malformed answer for "${event}"`);
    }

    // Emits an event, then waits for a success event or for the server ERROR event.
    waitFor<T>(successEvent: string, send: () => void, timeoutMessage: string): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const stop = (): void => {
                clearTimeout(timer);
                offSuccess();
                offError();
            };
            const timer = setTimeout(() => {
                stop();
                reject(new Error(timeoutMessage));
            }, REQUEST_TIMEOUT_MS);
            const offSuccess = this.once<[T]>(successEvent, (data) => {
                stop();
                resolve(data);
            });
            const offError = this.once<[{ message: string }]>(ClientEvents.ERROR, (error) => {
                stop();
                reject(new Error(error.message));
            });

            send();
        });
    }

    /**
     * Calls the listener with every message sent and received, and with connection changes.
     * The socket is only watched while at least one listener exists. Returns the unsubscribe
     * function.
     */
    onTraffic(listener: TrafficListener): () => void {
        this.trafficListeners.add(listener);
        this.stopWatching ??= this.watchSocket();

        return () => {
            this.trafficListeners.delete(listener);
            if (this.trafficListeners.size === 0) {
                this.stopWatching?.();
                this.stopWatching = null;
            }
        };
    }

    // What this channel sends is recorded by emit and request; this adds what the server sends.
    private watchSocket(): () => void {
        const incoming = (event: string, ...args: unknown[]): void =>
            this.record('in', event, args);
        const connected = (): void => this.record('system', 'connect', []);
        const disconnected = (reason: string): void =>
            this.record('system', 'disconnect', [reason]);
        const failed = (error: Error): void =>
            this.record('system', 'connect_error', [error.message]);

        this.socket.onAny(incoming);
        this.socket.on('connect', connected);
        this.socket.on('disconnect', disconnected);
        this.socket.on('connect_error', failed);

        return () => {
            this.socket.offAny(incoming);
            this.socket.off('connect', connected);
            this.socket.off('disconnect', disconnected);
            this.socket.off('connect_error', failed);
        };
    }

    // At most MAX_RECORDS_PER_SECOND entries a second: beyond that, entries are dropped
    private record(direction: TrafficDirection, event: string, args: unknown[]): void {
        if (this.trafficListeners.size === 0 || LATENCY_EVENTS.has(event)) {
            return;
        }

        const now = Date.now();
        if (now - this.recordWindowStart >= RECORD_WINDOW_MS) {
            this.recordWindowStart = now;
            this.recordsInWindow = 0;
        }
        if (this.recordsInWindow >= MAX_RECORDS_PER_SECOND) {
            return;
        }

        this.recordsInWindow++;

        const entry: TrafficEntry = {
            direction,
            event,
            data: args.length > 1 ? args : args[0],
            time: now,
        };
        for (const listener of [...this.trafficListeners]) listener(entry);
    }

    private once<T extends unknown[]>(event: string, handler: (...args: T) => void): () => void {
        const off = this.on<T>(event, (...args) => {
            off();
            handler(...args);
        });

        return off;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isErrorCode(value: unknown): value is ErrorCode {
    return Object.values<unknown>(ErrorCodes).includes(value);
}
