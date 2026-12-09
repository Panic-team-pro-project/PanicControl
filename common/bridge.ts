import eventsCodes from './eventsCodes.js';
import type { ErrorCode } from './eventsCodes.js';
import type { GameManifest } from './gameManifest.js';

const { ErrorCodes, ServerEvents } = eventsCodes;

export const BRIDGE_SOURCE = 'panic-control' as const;
export const BRIDGE_VERSION = 1 as const;

export const BridgeEvents = {
    READY: 'bridge:ready',
    SNAPSHOT: 'bridge:snapshot',
    PING: 'bridge:ping',
    PONG: 'bridge:pong',
    ERROR: 'bridge:error',
} as const;

export type BridgeEvent = (typeof BridgeEvents)[keyof typeof BridgeEvents];

export const BridgeErrorCodes = {
    NOT_ALLOWED: 'NOT_ALLOWED',
} as const;

export type BridgeErrorCode = (typeof BridgeErrorCodes)[keyof typeof BridgeErrorCodes];

export type BridgeError = {
    code: ErrorCode | BridgeErrorCode;
    message: string;
};

export type BridgeKind = 'emit' | 'event' | 'request' | 'response';

type BridgeBase = {
    source: typeof BRIDGE_SOURCE;
    version: typeof BRIDGE_VERSION;
    event: string;
    payload?: unknown;
};

export type BridgeMessage =
    | (BridgeBase & { kind: 'emit' | 'event' })
    | (BridgeBase & { kind: 'request'; id: string })
    | (BridgeBase & { kind: 'response'; id: string; error?: BridgeError });

export type BridgePlayer = {
    name: string;
    playerId: string;
    isConnected: boolean;
    isHost: boolean;
    role: string | null;
    status: string | null;
};

export type BridgeSnapshot = {
    game: GameManifest;
    players: BridgePlayer[];
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0;
}

function isStringOrNull(value: unknown): value is string | null {
    return value === null || typeof value === 'string';
}

const KNOWN_ERROR_CODES: ReadonlySet<string> = new Set<string>([
    ...Object.values(ErrorCodes),
    ...Object.values(BridgeErrorCodes),
]);

function parseResponseError(value: unknown): BridgeError | null {
    if (!isPlainObject(value)) {
        return null;
    }

    const { code, message } = value;
    if (typeof code !== 'string' || !KNOWN_ERROR_CODES.has(code)) {
        return null;
    }
    if (typeof message !== 'string') {
        return null;
    }

    return { code: code as BridgeError['code'], message };
}

export function parseBridgeMessage(data: unknown): BridgeMessage | null {
    if (!isPlainObject(data)) {
        return null;
    }

    if (data.source !== BRIDGE_SOURCE || data.version !== BRIDGE_VERSION) {
        return null;
    }

    if (!isNonEmptyString(data.event)) {
        return null;
    }

    const { kind, event } = data;
    const hasId = 'id' in data;
    const hasError = 'error' in data;
    const base = {
        source: BRIDGE_SOURCE,
        version: BRIDGE_VERSION,
        event,
        ...('payload' in data ? { payload: data.payload } : {}),
    };

    if (kind === 'emit' || kind === 'event') {
        if (hasId || hasError) {
            return null;
        }

        return { ...base, kind };
    }

    if (kind === 'request') {
        if (hasError || !isNonEmptyString(data.id)) {
            return null;
        }

        return { ...base, kind, id: data.id };
    }

    if (kind === 'response') {
        if (!isNonEmptyString(data.id)) {
            return null;
        }

        if (!hasError) {
            return { ...base, kind, id: data.id };
        }

        const error = parseResponseError(data.error);
        if (!error) {
            return null;
        }

        return { ...base, kind, id: data.id, error };
    }

    return null;
}

function isBridgePlayer(value: unknown): value is BridgePlayer {
    return (
        isPlainObject(value) &&
        typeof value.name === 'string' &&
        typeof value.playerId === 'string' &&
        typeof value.isConnected === 'boolean' &&
        typeof value.isHost === 'boolean' &&
        isStringOrNull(value.role) &&
        isStringOrNull(value.status)
    );
}

export function parseBridgeSnapshot(payload: unknown): BridgeSnapshot | null {
    if (!isPlainObject(payload)) {
        return null;
    }

    const { game, players } = payload;
    if (!isPlainObject(game) || typeof game.id !== 'string' || typeof game.name !== 'string') {
        return null;
    }
    if (!Array.isArray(players) || !players.every(isBridgePlayer)) {
        return null;
    }

    return {
        game: game as unknown as GameManifest,
        players: players.map((p) => ({
            name: p.name,
            playerId: p.playerId,
            isConnected: p.isConnected,
            isHost: p.isHost,
            role: p.role,
            status: p.status,
        })),
    };
}

export const BRIDGE_ERROR_MESSAGE_MAX = 500;
export const BRIDGE_ERROR_STACK_MAX = 4000;

export interface BridgeErrorPayload {
    message: string;
    stack?: string;
}

export function parseBridgeError(payload: unknown): BridgeErrorPayload | null {
    if (!isPlainObject(payload)) {
        return null;
    }

    const { message, stack } = payload;
    if (!isNonEmptyString(message)) {
        return null;
    }

    const result: BridgeErrorPayload = { message: message.slice(0, BRIDGE_ERROR_MESSAGE_MAX) };
    if (stack !== undefined) {
        if (typeof stack !== 'string') {
            return null;
        }
        result.stack = stack.slice(0, BRIDGE_ERROR_STACK_MAX);
    }

    return result;
}

export const GAME_ALLOWED_EVENTS: ReadonlySet<string> = new Set<string>([
    ServerEvents.BROADCAST_MESSAGE,
    ServerEvents.SEND_PRIVATE_MESSAGE,
    ServerEvents.SET_PLAYER_ROLE,
    ServerEvents.SET_PLAYER_STATUS,
    ServerEvents.SET_CONTROLLER_LAYOUT,
    ServerEvents.PING_SERVER,
    ServerEvents.PING_PLAYER,
    BridgeEvents.READY,
    BridgeEvents.PONG,
    BridgeEvents.ERROR,
]);

export function isGameAllowedEvent(event: string): boolean {
    return GAME_ALLOWED_EVENTS.has(event);
}
