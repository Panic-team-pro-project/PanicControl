import { ServerEvents } from '../events/index.js';

export const bridgeSource = 'panic-control' as const;
export const bridgeVersion = 1 as const;

export const BridgeEvents = {
    ready: 'bridge:ready',
    snapshot: 'bridge:snapshot',
    ping: 'bridge:ping',
    pong: 'bridge:pong',
    error: 'bridge:error',
} as const;

export type BridgeEvent = (typeof BridgeEvents)[keyof typeof BridgeEvents];

export const BridgeErrorCodes = {
    notAllowed: 'NOT_ALLOWED',
} as const;

export type BridgeErrorCode = (typeof BridgeErrorCodes)[keyof typeof BridgeErrorCodes];

export const bridgeErrorMessageMax = 500;
export const bridgeErrorStackMax = 4000;

export const gameAllowedEvents: ReadonlySet<string> = new Set<string>([
    ServerEvents.broadcastMessage,
    ServerEvents.sendPrivateMessage,
    ServerEvents.setPlayerRole,
    ServerEvents.setPlayerStatus,
    ServerEvents.setControllerLayout,
    ServerEvents.endGame,
    ServerEvents.unlockAchievement,
    ServerEvents.pingServer,
    ServerEvents.pingPlayer,
    BridgeEvents.ready,
    BridgeEvents.pong,
    BridgeEvents.error,
]);

export function isGameAllowedEvent(event: string): boolean {
    return gameAllowedEvents.has(event);
}
