import {
    BridgeErrorCodes,
    bridgeErrorMessageMax,
    bridgeErrorStackMax,
    bridgeSource,
    bridgeVersion,
} from './bridge.js';
import type {
    BridgeError,
    BridgeErrorPayload,
    BridgeMessage,
    BridgePlayer,
    BridgeSnapshot,
} from './bridge.types.js';
import { isAvatarId } from '../accounts/index.js';
import { ErrorCodes } from '../events/index.js';
import type { GameManifest } from '../gameManifest/index.js';
import { isNonEmptyString, isPlainObject, isStringOrNull } from '../validation/index.js';

const knownErrorCodes: ReadonlySet<string> = new Set<string>([
    ...Object.values(ErrorCodes),
    ...Object.values(BridgeErrorCodes),
]);

function parseResponseError(value: unknown): BridgeError | null {
    if (!isPlainObject(value)) {
        return null;
    }

    const { code, message } = value;
    if (typeof code !== 'string' || !knownErrorCodes.has(code)) {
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

    if (data.source !== bridgeSource || data.version !== bridgeVersion) {
        return null;
    }

    if (!isNonEmptyString(data.event)) {
        return null;
    }

    const { kind, event } = data;
    const hasId = 'id' in data;
    const hasError = 'error' in data;
    const base = {
        source: bridgeSource,
        version: bridgeVersion,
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
            avatar: isAvatarId(p.avatar) ? p.avatar : null,
        })),
    };
}

export function parseBridgeError(payload: unknown): BridgeErrorPayload | null {
    if (!isPlainObject(payload)) {
        return null;
    }

    const { message, stack } = payload;
    if (!isNonEmptyString(message)) {
        return null;
    }

    const result: BridgeErrorPayload = { message: message.slice(0, bridgeErrorMessageMax) };
    if (stack !== undefined) {
        if (typeof stack !== 'string') {
            return null;
        }
        result.stack = stack.slice(0, bridgeErrorStackMax);
    }

    return result;
}
