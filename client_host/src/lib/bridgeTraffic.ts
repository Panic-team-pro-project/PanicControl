import { BridgeEvents, ClientEvents, ServerEvents } from 'sdk';
import type { TrafficEntry } from 'sdk';

export const BRIDGE_TRAFFIC_PER_KEY = 10;
export const BRIDGE_TRAFFIC_TOTAL = 100;
export const BRIDGE_TRAFFIC_WINDOW_MS = 1000;

export const BRIDGE_IGNORED_EVENTS: ReadonlySet<string> = new Set([
    ServerEvents.PING_SERVER,
    ServerEvents.PING_PLAYER,
    ClientEvents.LATENCY_PONG,
    BridgeEvents.PING,
    BridgeEvents.PONG,
]);

export function trafficKey(entry: TrafficEntry): string {
    const base = `${entry.direction}|${entry.event}`;
    if (entry.event !== ClientEvents.PLAYER_ACTION) {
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

export interface BridgeTrafficLimiterOptions {
    perKey?: number;
    total?: number;
    windowMs?: number;
}

export function createBridgeTrafficLimiter(options: BridgeTrafficLimiterOptions = {}): {
    accept(entry: TrafficEntry): boolean;
} {
    const perKey = options.perKey ?? BRIDGE_TRAFFIC_PER_KEY;
    const total = options.total ?? BRIDGE_TRAFFIC_TOTAL;
    const windowMs = options.windowMs ?? BRIDGE_TRAFFIC_WINDOW_MS;
    const counts = new Map<string, number>();
    let windowStart = Number.NEGATIVE_INFINITY;
    let windowTotal = 0;

    return {
        accept(entry) {
            if (BRIDGE_IGNORED_EVENTS.has(entry.event)) {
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
