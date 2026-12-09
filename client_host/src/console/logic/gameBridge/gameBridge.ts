import {
    BridgeErrorCodes,
    BridgeEvents,
    isGameAllowedEvent,
    parseBridgeError,
    parseBridgeMessage,
} from 'sdk';
import type { BridgeMessage } from 'sdk';
import { createBridgePoster } from './bridgePoster';
import type { GameBridge, GameBridgeOptions } from './gameBridge.types';
import { dispatchGameRequest, forwardConsoleEvents, toErrorBody } from './gameRequests';

export function createGameBridge(options: GameBridgeOptions): GameBridge {
    const { sdk, getTarget, getGame, getPlayers, onReady, onPong, onGameError } = options;
    const poster = createBridgePoster(getTarget, options.onTraffic);
    const { sendEvent, fail, succeed } = poster;
    let disposed = false;

    async function handleAllowed(message: BridgeMessage): Promise<void> {
        if (message.event === BridgeEvents.ready) {
            sendEvent(BridgeEvents.snapshot, { game: getGame(), players: getPlayers() });
            succeed(message);
            onReady?.();
            return;
        }
        if (message.event === BridgeEvents.pong) {
            onPong?.();
            return;
        }
        if (message.event === BridgeEvents.error) {
            const error = parseBridgeError(message.payload);
            if (error !== null) {
                onGameError?.(error);
            }
            return;
        }

        const run = dispatchGameRequest(message, sdk, sendEvent);
        if (run === null) {
            fail(message, {
                code: 'INVALID_PAYLOAD',
                message: `Invalid payload for "${message.event}"`,
            });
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
        const target = disposed ? null : getTarget();
        if (target === null || event.source !== target) {
            return;
        }

        const message = parseBridgeMessage(event.data);
        if (message === null || (message.kind !== 'emit' && message.kind !== 'request')) {
            return;
        }

        poster.trace('in', message as unknown as Record<string, unknown>);
        if (!isGameAllowedEvent(message.event)) {
            fail(message, {
                code: BridgeErrorCodes.notAllowed,
                message: `Event "${message.event}" is not allowed from a game`,
            });
            return;
        }

        void handleAllowed(message);
    }

    const unsubscribes = forwardConsoleEvents(sdk, sendEvent);

    function dispose(): void {
        if (disposed) {
            return;
        }

        disposed = true;
        poster.close();
        unsubscribes.forEach((unsubscribe) => unsubscribe());
    }

    return { handleMessage, ping: () => sendEvent(BridgeEvents.ping), dispose };
}
