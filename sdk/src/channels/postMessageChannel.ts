import { ClientEvents } from 'common/events';
import {
    BridgeErrorCodes,
    BridgeEvents,
    type BridgeKind,
    type BridgeSnapshot,
    bridgeSource,
    bridgeVersion,
    isGameAllowedEvent,
    parseBridgeMessage,
    parseBridgeSnapshot,
} from 'common/bridge';
import { PanicControlError } from '../errors.js';
import type { Channel } from './channel.js';
import { GameErrorReporter } from './gameErrorReporter.js';
import type { BridgeWindow, PostMessageChannelOptions } from './postMessageChannel.types.js';
import { latencyEvents, TrafficRecorder, type TrafficListener } from './trafficRecorder.js';
import { defaultRequestTimeoutMs, waitForEvent } from './waitForEvent.js';

type Handler = (...args: never[]) => void;

type Pending = {
    event: string;
    timer: ReturnType<typeof setTimeout>;
    resolve: () => void;
    reject: (error: PanicControlError) => void;
};

/**
 * Channel of the screen page of a game, loaded in a sandboxed iframe on the console: it talks to
 * the console page through `postMessage` instead of opening a socket. The phone controller is
 * rendered by the platform and never uses it.
 *
 * Security: only messages coming from `window.parent` that pass `parseBridgeMessage` are handled,
 * everything else is ignored. Messages are posted with target origin `'*'` by default, because a
 * sandboxed iframe has an opaque origin that the platform cannot be matched against; the platform
 * validates what it receives, and only lets through the events a game may send.
 *
 * The first `bridge:snapshot` connects the channel (`'connect'` fires once). A later snapshot is a
 * full resync: `bridge:snapshot`, `game_started` and `update_players` are dispatched again, without
 * a second `'connect'`. The id is always `undefined`.
 *
 * It also answers the platform's `bridge:ping` with `bridge:pong` (liveness check), and reports the
 * uncaught errors of the game with `bridge:error` (`GameErrorReporter`).
 */
export class PostMessageChannel implements Channel {
    private readonly win: BridgeWindow;
    private readonly parentOrigin: string;
    private readonly requestTimeoutMs: number;
    private readonly listeners = new Map<string, Set<Handler>>();
    private readonly pending = new Map<string, Pending>();
    private readonly traffic = new TrafficRecorder();
    private connected = false;
    private closed = false;
    private nextRequestId = 0;
    private readonly readyTimer: ReturnType<typeof setTimeout>;
    private readonly errors = new GameErrorReporter((report) => {
        if (!this.closed) {
            this.post('emit', BridgeEvents.error, true, report);
        }
    });

    private readonly onMessage = (event: MessageEvent): void => {
        if (event.source !== this.win.parent) {
            return;
        }

        const message = parseBridgeMessage(event.data);
        if (message === null) {
            return;
        }
        if (message.kind === 'event') {
            this.handleEvent(message.event, message.payload);
        } else if (message.kind === 'response') {
            this.handleResponse(message.id, message.error);
        }
    };

    constructor(options: PostMessageChannelOptions = {}) {
        const win = options.window ?? (globalThis as { window?: BridgeWindow }).window;
        if (win === undefined) {
            throw new Error('PostMessageChannel needs a window');
        }

        this.win = win;
        this.parentOrigin = options.parentOrigin ?? '*';
        this.requestTimeoutMs = options.requestTimeoutMs ?? defaultRequestTimeoutMs;

        this.win.addEventListener('message', this.onMessage);
        this.win.addEventListener('error', this.errors.onError);
        this.win.addEventListener('unhandledrejection', this.errors.onUnhandledRejection);
        this.readyTimer = setTimeout(() => this.emit(BridgeEvents.ready), 0);
    }

    /** Always `undefined`: the console page has no connection id of its own. */
    get id(): string | undefined {
        return undefined;
    }

    /**
     * Sends an event to the platform. The bridge carries a single payload: only the first argument
     * is posted, and a warning is logged when there are more.
     */
    emit(event: string, ...args: unknown[]): void {
        if (this.closed) {
            return;
        }

        if (!isGameAllowedEvent(event)) {
            queueMicrotask(() => {
                if (!this.closed) {
                    this.dispatch(ClientEvents.error, notAllowedError(event));
                }
            });

            return;
        }

        if (args.length > 1) {
            console.warn(
                `"${event}": the bridge carries a single payload, extra arguments are dropped`,
            );
        }

        this.post('emit', event, args.length > 0, args[0]);
        this.traffic.record('out', event, args);
    }

    on<T extends unknown[]>(event: string, handler: (...args: T) => void): () => void {
        let set = this.listeners.get(event);
        if (set === undefined) {
            set = new Set();
            this.listeners.set(event, set);
        }

        const stored = handler as unknown as Handler;
        set.add(stored);

        return () => {
            set.delete(stored);
        };
    }

    request(
        event: string,
        payload: unknown = {},
        timeoutMs: number = this.requestTimeoutMs,
    ): Promise<void> {
        if (this.closed) {
            return Promise.reject(new PanicControlError('DISCONNECTED', 'The SDK is disconnected'));
        }

        if (!isGameAllowedEvent(event)) {
            const error = notAllowedError(event);
            return Promise.reject(new PanicControlError('NOT_ALLOWED', error.message));
        }

        return new Promise<void>((resolve, reject) => {
            const id = String(++this.nextRequestId);
            const timer = setTimeout(() => {
                this.pending.delete(id);
                this.recordSystem(`${event} (timeout)`);
                reject(
                    new PanicControlError('TIMEOUT', `No answer from the platform for "${event}"`),
                );
            }, timeoutMs);
            this.pending.set(id, { event, timer, resolve, reject });
            this.post('request', event, true, payload, id);
            this.traffic.record('out', event, [payload]);
        });
    }

    waitFor<T>(successEvent: string, send: () => void, timeoutMessage: string): Promise<T> {
        return waitForEvent<T>(
            (event, handler) => this.on(event, handler),
            successEvent,
            send,
            timeoutMessage,
        );
    }

    onTraffic(listener: TrafficListener): () => void {
        return this.traffic.add(listener);
    }

    disconnect(): void {
        if (this.closed) {
            return;
        }
        this.closed = true;
        this.win.removeEventListener('message', this.onMessage);
        this.win.removeEventListener('error', this.errors.onError);
        this.win.removeEventListener('unhandledrejection', this.errors.onUnhandledRejection);
        clearTimeout(this.readyTimer);

        for (const pending of this.pending.values()) {
            clearTimeout(pending.timer);
            pending.reject(
                new PanicControlError(
                    'DISCONNECTED',
                    `Disconnected before "${pending.event}" was answered`,
                ),
            );
        }
        this.pending.clear();

        if (this.connected) {
            this.connected = false;
            this.recordSystem('disconnect', 'client disconnect');
            this.dispatch('disconnect', 'client disconnect');
        }
    }

    private post(
        kind: BridgeKind,
        event: string,
        withPayload: boolean,
        payload?: unknown,
        id?: string,
    ): void {
        this.win.parent.postMessage(
            {
                source: bridgeSource,
                version: bridgeVersion,
                kind,
                event,
                ...(withPayload ? { payload } : {}),
                ...(id !== undefined ? { id } : {}),
            },
            this.parentOrigin,
        );
    }

    private handleEvent(event: string, payload: unknown): void {
        if (event === BridgeEvents.ping) {
            this.post('emit', BridgeEvents.pong, false);
            return;
        }

        if (event !== BridgeEvents.snapshot) {
            this.traffic.record('in', event, payload === undefined ? [] : [payload]);
            this.dispatch(event, payload);
            return;
        }

        const snapshot = parseBridgeSnapshot(payload);
        if (snapshot === null) {
            return;
        }

        this.handleSnapshot(snapshot);
    }

    private handleSnapshot(snapshot: BridgeSnapshot): void {
        if (!this.connected) {
            this.connected = true;
            this.recordSystem('connect');
            this.dispatch('connect');
        }

        this.traffic.record('in', BridgeEvents.snapshot, [snapshot]);
        this.dispatch(BridgeEvents.snapshot, snapshot);
        this.dispatch(ClientEvents.gameStarted, snapshot.game);
        this.dispatch(ClientEvents.updatePlayers, snapshot.players);
    }

    private handleResponse(id: string, error: { code: string; message: string } | undefined): void {
        const pending = this.pending.get(id);
        if (pending === undefined) {
            return;
        }

        this.pending.delete(id);
        clearTimeout(pending.timer);

        if (!latencyEvents.has(pending.event)) {
            this.traffic.record('in', `${pending.event} (ack)`, [
                error === undefined ? { ok: true } : { ok: false, error },
            ]);
        }

        if (error === undefined) {
            pending.resolve();
        } else {
            pending.reject(
                new PanicControlError(error.code as PanicControlError['code'], error.message),
            );
        }
    }

    private dispatch(event: string, ...args: unknown[]): void {
        const set = this.listeners.get(event);
        if (set === undefined) {
            return;
        }

        for (const handler of [...set]) {
            (handler as (...a: unknown[]) => void)(...args);
        }
    }

    private recordSystem(event: string, ...args: unknown[]): void {
        this.traffic.record('system', event, args);
    }
}

function notAllowedError(event: string): { code: string; message: string } {
    return {
        code: BridgeErrorCodes.notAllowed,
        message: `NOT_ALLOWED: "${event}" is reserved to the platform and cannot be sent from a game`,
    };
}
