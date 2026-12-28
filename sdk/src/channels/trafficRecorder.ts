import { ClientEvents, ServerEvents } from 'common/events';
import type { TrafficDirection, TrafficEntry } from './channel.types.js';

/** Events used to measure latency: never reported by `onTraffic`. */
export const latencyEvents: ReadonlySet<string> = new Set<string>([
    ServerEvents.pingServer,
    ServerEvents.pingPlayer,
    ServerEvents.answerPing,
    ClientEvents.latencyPing,
    ClientEvents.latencyPong,
]);

/** Most `onTraffic` entries reported per second and per SDK. */
export const maxRecordsPerSecond = 100;
const recordWindowMs = 1000;

/** Listener of `onTraffic`. */
export type TrafficListener = (entry: TrafficEntry) => void;

/** Builds `TrafficEntry`s for a set of listeners, skipping latency events and flooding. */
export class TrafficRecorder {
    private readonly listeners = new Set<TrafficListener>();
    private windowStart = 0;
    private recordsInWindow = 0;

    /** Whether at least one listener is registered. */
    get hasListeners(): boolean {
        return this.listeners.size > 0;
    }

    /** Registers a listener. Returns the unsubscribe function. */
    add(listener: TrafficListener): () => void {
        this.listeners.add(listener);

        return () => {
            this.listeners.delete(listener);
        };
    }

    /** Reports one message. At most `maxRecordsPerSecond` entries a second: the rest is dropped. */
    record(direction: TrafficDirection, event: string, args: unknown[]): void {
        if (this.listeners.size === 0 || latencyEvents.has(event)) {
            return;
        }

        const now = Date.now();
        if (now - this.windowStart >= recordWindowMs) {
            this.windowStart = now;
            this.recordsInWindow = 0;
        }
        if (this.recordsInWindow >= maxRecordsPerSecond) {
            return;
        }

        this.recordsInWindow++;

        const entry: TrafficEntry = {
            direction,
            event,
            data: args.length > 1 ? args : args[0],
            time: now,
        };
        for (const listener of [...this.listeners]) {
            listener(entry);
        }
    }
}
