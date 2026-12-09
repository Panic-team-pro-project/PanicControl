import eventsCodes from 'common';
import {
    BRIDGE_ERROR_MESSAGE_MAX,
    BRIDGE_ERROR_STACK_MAX,
    BRIDGE_SOURCE,
    BRIDGE_VERSION,
    BridgeEvents,
    BridgeErrorCodes,
    isGameAllowedEvent,
    parseBridgeMessage,
    parseBridgeSnapshot,
} from 'common/bridge';
import type { BridgeErrorPayload, BridgeKind, BridgeSnapshot } from 'common/bridge';
import type { Channel } from './channel.js';
import { PanicControlError } from './errors.js';
import { TrafficRecorder, LATENCY_EVENTS } from './traffic.js';
import type { TrafficListener } from './traffic.js';

const { ClientEvents } = eventsCodes;

const REQUEST_TIMEOUT_MS = 5000;
const ERROR_REPORT_LIMIT = 10;
const ERROR_REPORT_WINDOW_MS = 10_000;

type Handler = (...args: never[]) => void;

type Pending = {
    event: string;
    timer: ReturnType<typeof setTimeout>;
    resolve: () => void;
    reject: (error: PanicControlError) => void;
};

/** The part of `window` the channel needs: a parent to post to and `message` events. */
export interface BridgeWindow {
    parent: { postMessage(message: unknown, targetOrigin: string): void };
    addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
    addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
    addEventListener(
        type: 'unhandledrejection',
        listener: (event: PromiseRejectionEvent) => void,
    ): void;
    removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
    removeEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
    removeEventListener(
        type: 'unhandledrejection',
        listener: (event: PromiseRejectionEvent) => void,
    ): void;
}

/** Options of `PostMessageChannel`. */
export interface PostMessageChannelOptions {
    /** Window of the game. Defaults to the global `window`. */
    window?: BridgeWindow;
    /** Target origin of the messages posted to the platform. Defaults to `'*'`. */
    parentOrigin?: string;
    /** Time to wait for the answer of a request, in milliseconds. Defaults to 5000. */
    requestTimeoutMs?: number;
}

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
 * uncaught errors and unhandled promise rejections of the game with `bridge:error`, at most 10 per
 * 10 seconds. The errors are not swallowed: they still show in the game's devtools.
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
    private errorReports: number[] = [];

    private readonly onError = (event: ErrorEvent): void => {
        const stack: unknown = (event.error as { stack?: unknown } | null | undefined)?.stack;
        this.reportError(event.message, typeof stack === 'string' ? stack : undefined);
    };

    private readonly onUnhandledRejection = (event: PromiseRejectionEvent): void => {
        const reason: unknown = event.reason;
        if (reason instanceof Error) {
            this.reportError(reason.message, reason.stack);
        } else {
            this.reportError(String(reason), undefined);
        }
    };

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
        this.requestTimeoutMs = options.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;

        this.win.addEventListener('message', this.onMessage);
        this.win.addEventListener('error', this.onError);
        this.win.addEventListener('unhandledrejection', this.onUnhandledRejection);
        this.readyTimer = setTimeout(() => this.emit(BridgeEvents.READY), 0);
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
                    this.dispatch(ClientEvents.ERROR, notAllowedError(event));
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
            const offSuccess = this.on<[T]>(successEvent, (data) => {
                stop();
                resolve(data);
            });
            const offError = this.on<[{ message: string }]>(ClientEvents.ERROR, (error) => {
                stop();
                reject(new Error(error.message));
            });

            send();
        });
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
        this.win.removeEventListener('error', this.onError);
        this.win.removeEventListener('unhandledrejection', this.onUnhandledRejection);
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
                source: BRIDGE_SOURCE,
                version: BRIDGE_VERSION,
                kind,
                event,
                ...(withPayload ? { payload } : {}),
                ...(id !== undefined ? { id } : {}),
            },
            this.parentOrigin,
        );
    }

    private reportError(rawMessage: unknown, rawStack: string | undefined): void {
        try {
            if (this.closed) {
                return;
            }

            const now = Date.now();
            this.errorReports = this.errorReports.filter(
                (time) => now - time < ERROR_REPORT_WINDOW_MS,
            );
            if (this.errorReports.length >= ERROR_REPORT_LIMIT) {
                return;
            }
            this.errorReports.push(now);

            const text = typeof rawMessage === 'string' ? rawMessage : '';
            const report: BridgeErrorPayload = {
                message: (text === '' ? 'Unknown error' : text).slice(0, BRIDGE_ERROR_MESSAGE_MAX),
            };
            if (rawStack !== undefined && rawStack !== '') {
                report.stack = rawStack.slice(0, BRIDGE_ERROR_STACK_MAX);
            }

            this.post('emit', BridgeEvents.ERROR, true, report);
        } catch {
            // Reporting must never throw inside an error handler
        }
    }

    private handleEvent(event: string, payload: unknown): void {
        if (event === BridgeEvents.PING) {
            this.post('emit', BridgeEvents.PONG, false);
            return;
        }

        if (event !== BridgeEvents.SNAPSHOT) {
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

        this.traffic.record('in', BridgeEvents.SNAPSHOT, [snapshot]);
        this.dispatch(BridgeEvents.SNAPSHOT, snapshot);
        this.dispatch(ClientEvents.GAME_STARTED, snapshot.game);
        this.dispatch(ClientEvents.UPDATE_PLAYERS, snapshot.players);
    }

    private handleResponse(id: string, error: { code: string; message: string } | undefined): void {
        const pending = this.pending.get(id);
        if (pending === undefined) {
            return;
        }

        this.pending.delete(id);
        clearTimeout(pending.timer);

        if (!LATENCY_EVENTS.has(pending.event)) {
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
        code: BridgeErrorCodes.NOT_ALLOWED,
        message: `NOT_ALLOWED: "${event}" is reserved to the platform and cannot be sent from a game`,
    };
}
