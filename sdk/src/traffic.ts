import eventsCodes from 'common';
import type { TrafficDirection, TrafficEntry } from './Types/sharedTypes.js';

const { ClientEvents, ServerEvents } = eventsCodes;

/** Events used to measure latency: never reported by `onTraffic`. */
export const LATENCY_EVENTS: ReadonlySet<string> = new Set<string>([
    ServerEvents.PING_SERVER,
    ServerEvents.PING_PLAYER,
    ServerEvents.ANSWER_PING,
    ClientEvents.LATENCY_PING,
    ClientEvents.LATENCY_PONG,
]);

/** Most `onTraffic` entries reported per second and per SDK. */
export const MAX_RECORDS_PER_SECOND = 100;
const RECORD_WINDOW_MS = 1000;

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

    /** Reports one message. At most `MAX_RECORDS_PER_SECOND` entries a second: the rest is dropped. */
    record(direction: TrafficDirection, event: string, args: unknown[]): void {
        if (this.listeners.size === 0 || LATENCY_EVENTS.has(event)) {
            return;
        }

        const now = Date.now();
        if (now - this.windowStart >= RECORD_WINDOW_MS) {
            this.windowStart = now;
            this.recordsInWindow = 0;
        }
        if (this.recordsInWindow >= MAX_RECORDS_PER_SECOND) {
            return;
        }

        this.recordsInWindow++;

        const entry: TrafficEntry = {
            direction,
            event,
            data: args.length > 1 ? args : args[0],
            time: now,
        };
        for (const listener of [...this.listeners]) listener(entry);
    }
}
