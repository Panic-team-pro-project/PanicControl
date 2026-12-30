import {
    ClientEvents,
    ServerEvents,
    isNonEmptyString,
    isPlainObject,
    isStringOrNull,
    parseControllerLayout,
    parseEndGamePayload,
    parseUnlockAchievementPayload,
} from 'sdk';
import type { BridgeMessage } from 'sdk';
import type {
    BridgeConsole,
    BridgeErrorBody,
    GameRequestRun,
    SendGameEvent,
} from './gameBridge.types';

type Payload = Record<string, unknown>;
type RequestHandler = (payload: Payload, sdk: BridgeConsole, send: SendGameEvent) => GameRequestRun;

const handlers: Readonly<Record<string, RequestHandler>> = {
    [ServerEvents.broadcastMessage]: ({ type, data }, sdk) =>
        isNonEmptyString(type) ? () => sdk.broadcast(type, data) : null,
    [ServerEvents.sendPrivateMessage]: ({ playerId, type, data }, sdk) =>
        isNonEmptyString(playerId) && isNonEmptyString(type)
            ? () => sdk.sendToPlayer(playerId, type, data)
            : null,
    [ServerEvents.setPlayerRole]: ({ playerId, role }, sdk) =>
        isNonEmptyString(playerId) && isStringOrNull(role)
            ? () => sdk.setPlayerRole(playerId, role)
            : null,
    [ServerEvents.setPlayerStatus]: ({ playerId, status }, sdk) =>
        isNonEmptyString(playerId) && isStringOrNull(status)
            ? () => sdk.setPlayerStatus(playerId, status)
            : null,
    [ServerEvents.setControllerLayout]: (payload, sdk) => {
        const layout = parseControllerLayout(payload.layout);
        const { playerId } = payload;
        if (layout === null) {
            return null;
        }
        if (playerId === undefined) {
            return () => sdk.setControllerLayout(layout);
        }

        return isNonEmptyString(playerId) ? () => sdk.setControllerLayout(layout, playerId) : null;
    },
    [ServerEvents.endGame]: (payload, sdk) => {
        const parsed = parseEndGamePayload(payload);

        return parsed === null ? null : () => sdk.endGame(parsed);
    },
    [ServerEvents.unlockAchievement]: (payload, sdk) => {
        const parsed = parseUnlockAchievementPayload(payload);

        return parsed === null
            ? null
            : () => sdk.unlockAchievement(parsed.playerId, parsed.achievementId);
    },
    [ServerEvents.pingPlayer]: ({ playerId, pingId }, sdk, send) =>
        isNonEmptyString(playerId) && typeof pingId === 'number'
            ? async () => {
                  await sdk.measureLatency(playerId);
                  send(ClientEvents.latencyPong, { playerId, pingId });
              }
            : null,
};

export function dispatchGameRequest(
    message: BridgeMessage,
    sdk: BridgeConsole,
    send: SendGameEvent,
): GameRequestRun {
    if (message.event === ServerEvents.pingServer) {
        return async () => {
            await sdk.measureServerLatency();
        };
    }

    const handler = handlers[message.event];
    if (handler === undefined || !isPlainObject(message.payload)) {
        return null;
    }

    return handler(message.payload, sdk, send);
}

export function toErrorBody(err: unknown): BridgeErrorBody {
    const code =
        isPlainObject(err) || err instanceof Error ? (err as { code?: unknown }).code : null;
    const message = err instanceof Error ? err.message : 'Request failed';
    return { code: typeof code === 'string' ? code : 'INVALID_PAYLOAD', message };
}

export function forwardConsoleEvents(sdk: BridgeConsole, send: SendGameEvent): (() => void)[] {
    return [
        sdk.onAnyAction((playerId, type, data) => {
            send(ClientEvents.playerAction, {
                playerId,
                type,
                ...(data === undefined ? {} : { data }),
            });
        }),
        sdk.onUpdatePlayers((players) => send(ClientEvents.updatePlayers, players)),
        sdk.onDisconnectedUser((playerId) => send(ClientEvents.disconnectedUser, { playerId })),
    ];
}
