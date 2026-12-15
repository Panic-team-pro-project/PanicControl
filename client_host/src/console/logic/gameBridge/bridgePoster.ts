import { bridgeSource, bridgeVersion, ClientEvents } from 'sdk';
import type { TrafficDirection, TrafficEntry } from 'sdk';
import { createBridgeTrafficLimiter } from '../bridgeTraffic';
import type { BridgePoster, BridgeTarget } from './gameBridge.types';

export function createBridgePoster(
    getTarget: () => BridgeTarget | null,
    onTraffic: ((entry: TrafficEntry) => void) | undefined,
): BridgePoster {
    let closed = false;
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
        const target = closed ? null : getTarget();
        if (target === null) {
            return;
        }

        const envelope = { source: bridgeSource, version: bridgeVersion, ...message };
        target.postMessage(envelope, '*');
        trace('out', envelope);
    }

    function sendEvent(event: string, payload?: unknown): void {
        post({ kind: 'event', event, ...(payload === undefined ? {} : { payload }) });
    }

    return {
        trace,
        sendEvent,
        fail(message, error) {
            if (message.kind === 'request') {
                post({ kind: 'response', event: message.event, id: message.id, error });
            } else {
                sendEvent(ClientEvents.error, error);
            }
        },
        succeed(message) {
            if (message.kind === 'request') {
                post({ kind: 'response', event: message.event, id: message.id });
            }
        },
        close() {
            closed = true;
        },
    };
}
