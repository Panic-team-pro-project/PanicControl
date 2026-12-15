import { BridgeEvents, ClientEvents, ServerEvents } from 'sdk';
import type { TrafficEntry } from 'sdk';
import type { BridgeTrafficLimiterOptions } from './bridgeTraffic.types';

export const bridgeTrafficPerKey = 10;
export const bridgeTrafficTotal = 100;
export const bridgeTrafficWindowMs = 1000;

export const bridgeIgnoredEvents: ReadonlySet<string> = new Set([
    ServerEvents.pingServer,
    ServerEvents.pingPlayer,
    ClientEvents.latencyPong,
    BridgeEvents.ping,
    BridgeEvents.pong,
]);

export function trafficKey(entry: TrafficEntry): string {
    const base = `${entry.direction}|${entry.event}`;
    if (entry.event !== ClientEvents.playerAction) {
        return base;
    }

    const { data } = entry;
    const payload =
        typeof data === 'object' && data !== null ? (data as { payload?: unknown }).payload : null;
    if (typeof payload !== 'object' || payload === null) {
        return base;
    }

    const { playerId, type } = payload as { playerId?: unknown; type?: unknown };
    return typeof playerId === 'string' && typeof type === 'string'
        ? `${base}|${playerId}|${type}`
        : base;
}

export function createBridgeTrafficLimiter(options: BridgeTrafficLimiterOptions = {}): {
    accept(entry: TrafficEntry): boolean;
} {
    const perKey = options.perKey ?? bridgeTrafficPerKey;
    const total = options.total ?? bridgeTrafficTotal;
    const windowMs = options.windowMs ?? bridgeTrafficWindowMs;
    const counts = new Map<string, number>();
    let windowStart = Number.NEGATIVE_INFINITY;
    let windowTotal = 0;

    return {
        accept(entry) {
            if (bridgeIgnoredEvents.has(entry.event)) {
                return false;
            }

            if (entry.time - windowStart >= windowMs || entry.time < windowStart) {
                windowStart = entry.time;
                windowTotal = 0;
                counts.clear();
            }

            const key = trafficKey(entry);
            const count = counts.get(key) ?? 0;
            if (windowTotal >= total || count >= perKey) {
                return false;
            }

            counts.set(key, count + 1);
            windowTotal += 1;
            return true;
        },
    };
}
