import {
    BRIDGE_SOURCE,
    BRIDGE_VERSION,
    BridgeErrorCodes,
    BridgeEvents,
    ClientEvents,
    ServerEvents,
    isGameAllowedEvent,
    parseBridgeError,
    parseBridgeMessage,
    parseControllerLayout,
} from 'sdk';
import type {
    BridgeErrorPayload,
    BridgeMessage,
    ControllerLayout,
    GameManifest,
    PlayerListInfo,
    TrafficDirection,
    TrafficEntry,
} from 'sdk';
import { createBridgeTrafficLimiter } from './bridgeTraffic';

export interface BridgeConsole {
    broadcast(type: string, data?: unknown): void;
    sendToPlayer(playerId: string, type: string, data?: unknown): Promise<void>;
    setPlayerRole(playerId: string, role: string | null): Promise<void>;
    setPlayerStatus(playerId: string, status: string | null): Promise<void>;
    setControllerLayout(layout: ControllerLayout, playerId?: string): Promise<void>;
    measureServerLatency(timeoutMs?: number): Promise<number>;
    measureLatency(playerId: string, timeoutMs?: number): Promise<number>;
    onAnyAction(callback: (playerId: string, type: string, data: unknown) => void): () => void;
    onUpdatePlayers(callback: (players: PlayerListInfo[]) => void): () => void;
    onDisconnectedUser(callback: (playerId: string) => void): () => void;
}

export interface BridgeTarget {
    postMessage(message: unknown, targetOrigin: string): void;
}

export interface GameBridgeOptions {
    sdk: BridgeConsole;
    getTarget: () => BridgeTarget | null;
    getGame: () => GameManifest;
    getPlayers: () => PlayerListInfo[];
    onReady?: () => void;
    onPong?: () => void;
    onGameError?: (error: BridgeErrorPayload) => void;
    onTraffic?: (entry: TrafficEntry) => void;
}

export interface GameBridge {
    handleMessage(event: { source: unknown; data: unknown }): void;
    ping(): void;
    dispose(): void;
}

type ErrorBody = { code: string; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0;
}

function isStringOrNull(value: unknown): value is string | null {
    return value === null || typeof value === 'string';
}

function toErrorBody(err: unknown): ErrorBody {
    const code = isRecord(err) || err instanceof Error ? (err as { code?: unknown }).code : null;
    const message = err instanceof Error ? err.message : 'Request failed';
    return { code: typeof code === 'string' ? code : 'INVALID_PAYLOAD', message };
}

export function createGameBridge(options: GameBridgeOptions): GameBridge {
    const { sdk, getTarget, getGame, getPlayers, onReady, onPong, onGameError, onTraffic } =
        options;
    let disposed = false;
    const limiter = createBridgeTrafficLimiter();

    function trace(direction: TrafficDirection, message: Record<string, unknown>): void {
        if (onTraffic === undefined) {
            return;
        }

        const { source: _source, version: _version, event, ...data } = message;
        const entry: TrafficEntry = {
            direction,
            event: typeof event === 'string' ? event : '',
            data,
            time: Date.now(),
        };
        try {
            if (limiter.accept(entry)) {
                onTraffic(entry);
            }
        } catch {
            // A journal bug must never break the bridge
        }
    }

    function post(message: Record<string, unknown>): void {
        if (disposed) {
            return;
        }

        const target = getTarget();
        if (target === null) {
            return;
        }

        const envelope = { source: BRIDGE_SOURCE, version: BRIDGE_VERSION, ...message };
        target.postMessage(envelope, '*');
        trace('out', envelope);
    }

    function sendEvent(event: string, payload?: unknown): void {
        post({ kind: 'event', event, ...(payload === undefined ? {} : { payload }) });
    }

    function fail(message: BridgeMessage, error: ErrorBody): void {
        if (message.kind === 'request') {
            post({ kind: 'response', event: message.event, id: message.id, error });
        } else {
            sendEvent(ClientEvents.ERROR, error);
        }
    }

    function succeed(message: BridgeMessage): void {
        if (message.kind === 'request') {
            post({ kind: 'response', event: message.event, id: message.id });
        }
    }

    function invalid(message: BridgeMessage): void {
        fail(message, {
            code: 'INVALID_PAYLOAD',
            message: `Invalid payload for "${message.event}"`,
        });
    }

    function dispatch(message: BridgeMessage): (() => Promise<void> | void) | null {
        if (message.event === ServerEvents.PING_SERVER) {
            return async () => {
                await sdk.measureServerLatency();
            };
        }

        const payload = isRecord(message.payload) ? message.payload : null;
        if (payload === null) {
            return null;
        }

        switch (message.event) {
            case ServerEvents.BROADCAST_MESSAGE:
                if (!isNonEmptyString(payload.type)) {
                    return null;
                }

                return () => sdk.broadcast(payload.type as string, payload.data);
            case ServerEvents.SEND_PRIVATE_MESSAGE:
                if (!isNonEmptyString(payload.playerId) || !isNonEmptyString(payload.type)) {
                    return null;
                }

                return () =>
                    sdk.sendToPlayer(
                        payload.playerId as string,
                        payload.type as string,
                        payload.data,
                    );
            case ServerEvents.SET_PLAYER_ROLE:
                if (!isNonEmptyString(payload.playerId) || !isStringOrNull(payload.role)) {
                    return null;
                }

                return () => sdk.setPlayerRole(payload.playerId as string, payload.role as null);
            case ServerEvents.SET_PLAYER_STATUS:
                if (!isNonEmptyString(payload.playerId) || !isStringOrNull(payload.status)) {
                    return null;
                }

                return () =>
                    sdk.setPlayerStatus(payload.playerId as string, payload.status as null);
            case ServerEvents.SET_CONTROLLER_LAYOUT: {
                const layout = parseControllerLayout(payload.layout);
                const { playerId } = payload;
                if (layout === null || (playerId !== undefined && !isNonEmptyString(playerId))) {
                    return null;
                }

                return () =>
                    playerId === undefined
                        ? sdk.setControllerLayout(layout)
                        : sdk.setControllerLayout(layout, playerId);
            }
            case ServerEvents.PING_PLAYER: {
                const { playerId, pingId } = payload;
                if (!isNonEmptyString(playerId) || typeof pingId !== 'number') {
                    return null;
                }

                return async () => {
                    await sdk.measureLatency(playerId);
                    sendEvent(ClientEvents.LATENCY_PONG, { playerId, pingId });
                };
            }
            default:
                return null;
        }
    }

    async function handleAllowed(message: BridgeMessage): Promise<void> {
        if (message.event === BridgeEvents.READY) {
            sendEvent(BridgeEvents.SNAPSHOT, { game: getGame(), players: getPlayers() });
            succeed(message);
            onReady?.();
            return;
        }

        if (message.event === BridgeEvents.PONG) {
            onPong?.();
            return;
        }

        if (message.event === BridgeEvents.ERROR) {
            const error = parseBridgeError(message.payload);
            if (error !== null) {
                onGameError?.(error);
            }
            return;
        }

        const run = dispatch(message);
        if (run === null) {
            invalid(message);
            return;
        }

        try {
            await run();
        } catch (err) {
            fail(message, toErrorBody(err));
            return;
        }
        succeed(message);
    }

    function handleMessage(event: { source: unknown; data: unknown }): void {
        if (disposed) {
            return;
        }

        const target = getTarget();
        if (target === null || event.source !== target) {
            return;
        }

        const message = parseBridgeMessage(event.data);
        if (message === null || (message.kind !== 'emit' && message.kind !== 'request')) {
            return;
        }

        trace('in', message as unknown as Record<string, unknown>);

        if (!isGameAllowedEvent(message.event)) {
            fail(message, {
                code: BridgeErrorCodes.NOT_ALLOWED,
                message: `Event "${message.event}" is not allowed from a game`,
            });
            return;
        }

        void handleAllowed(message);
    }

    const unsubscribes = [
        sdk.onAnyAction((playerId, type, data) => {
            sendEvent(ClientEvents.PLAYER_ACTION, {
                playerId,
                type,
                ...(data === undefined ? {} : { data }),
            });
        }),
        sdk.onUpdatePlayers((players) => sendEvent(ClientEvents.UPDATE_PLAYERS, players)),
        sdk.onDisconnectedUser((playerId) =>
            sendEvent(ClientEvents.DISCONNECTED_USER, { playerId }),
        ),
    ];

    function dispose(): void {
        if (disposed) {
            return;
        }

        disposed = true;
        unsubscribes.forEach((unsubscribe) => unsubscribe());
    }

    function ping(): void {
        sendEvent(BridgeEvents.PING);
    }

    return { handleMessage, ping, dispose };
}
