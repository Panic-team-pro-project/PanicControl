import { describe, it, expect } from 'vitest';
import { BridgeEvents, isGameAllowedEvent } from '../../bridge/bridge.js';
import { ServerEvents } from '../../events/eventsCodes.js';

describe('isGameAllowedEvent', () => {
    it('allows the events a game may send', () => {
        for (const event of [
            ServerEvents.broadcastMessage,
            ServerEvents.setPlayerRole,
            ServerEvents.setControllerLayout,
            ServerEvents.endGame,
            ServerEvents.unlockAchievement,
            ServerEvents.pingPlayer,
            BridgeEvents.ready,
            BridgeEvents.pong,
            BridgeEvents.error,
        ]) {
            expect(isGameAllowedEvent(event)).toBe(true);
        }
    });

    it('refuses platform events', () => {
        for (const event of [
            ServerEvents.createRoom,
            ServerEvents.joinRoom,
            ServerEvents.reconnectToRoom,
            ServerEvents.navigateCatalogue,
            ServerEvents.startGame,
            ServerEvents.stopGame,
            ServerEvents.sendAction,
            ServerEvents.answerPing,
            BridgeEvents.snapshot,
            BridgeEvents.ping,
        ]) {
            expect(isGameAllowedEvent(event)).toBe(false);
        }
    });
});
