import { describe, it, expect } from 'vitest';
import { BridgeEvents, isGameAllowedEvent } from '../../bridge/bridge.js';
import { ServerEvents } from '../../events/eventsCodes.js';

describe('isGameAllowedEvent', () => {
    it('allows game events', () => {
        for (const e of ['broadcast_message', 'set_player_role', 'ping_player', 'bridge:ready']) {
            expect(isGameAllowedEvent(e)).toBe(true);
        }
    });

    it('allows the controller layout event', () => {
        expect(isGameAllowedEvent(ServerEvents.setControllerLayout)).toBe(true);
    });

    it('allows the end of game event', () => {
        expect(isGameAllowedEvent(ServerEvents.endGame)).toBe(true);
        expect(isGameAllowedEvent('end_game')).toBe(true);
    });

    it('allows the achievement unlock event', () => {
        expect(isGameAllowedEvent(ServerEvents.unlockAchievement)).toBe(true);
        expect(isGameAllowedEvent('unlock_achievement')).toBe(true);
    });

    it('refuses platform events', () => {
        const refused = [
            'create_room',
            'join_room',
            'reconnect_to_room',
            'navigate_catalogue',
            'start_game',
            'stop_game',
            'bridge:snapshot',
            'send_action',
            'answer_ping',
        ];
        for (const e of refused) expect(isGameAllowedEvent(e)).toBe(false);
    });
});

describe('bridge watchdog events', () => {
    it('lets the game answer pings and report errors', () => {
        expect(isGameAllowedEvent(BridgeEvents.pong)).toBe(true);
        expect(isGameAllowedEvent(BridgeEvents.error)).toBe(true);
    });

    it('does not let the game send pings or stop itself', () => {
        expect(isGameAllowedEvent(BridgeEvents.ping)).toBe(false);
        expect(isGameAllowedEvent(ServerEvents.stopGame)).toBe(false);
    });
});
