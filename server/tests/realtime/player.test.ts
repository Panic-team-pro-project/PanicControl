import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Player } from '../../src/realtime/player.js';

describe('Player', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('starts connected and not host', () => {
        const player = new Player('socket-1', 'player-1', 'Mario');

        expect(player).toMatchObject({
            socketId: 'socket-1',
            playerId: 'player-1',
            name: 'Mario',
            isConnected: true,
            isHost: false,
        });
        expect(player.disconnectTimer).toBeUndefined();
    });

    it('starts without role or status, and resets them', () => {
        const player = new Player('socket-1', 'player-1', 'Mario');
        expect(player.role).toBeNull();
        expect(player.status).toBeNull();

        player.role = 'wolf';
        player.status = 'alive';
        player.resetGameState();

        expect(player.role).toBeNull();
        expect(player.status).toBeNull();
    });

    it('clears its controller layout when the game state is reset', () => {
        const player = new Player('socket-1', 'player-1', 'Mario');
        expect(player.controllerLayout).toBeNull();

        player.controllerLayout = { components: [{ type: 'dpad', id: 'pad' }] };
        player.resetGameState();

        expect(player.controllerLayout).toBeNull();
    });

    it('can be created as the host', () => {
        expect(new Player('socket-1', 'player-1', 'Mario', true).isHost).toBe(true);
    });

    it('cancels its disconnect timer', () => {
        const player = new Player('socket-1', 'player-1', 'Mario');
        const onTimeout = vi.fn();
        player.disconnectTimer = setTimeout(() => onTimeout(), 30_000);

        player.resetDisconnectTimer();
        vi.advanceTimersByTime(30_000);

        expect(onTimeout).not.toHaveBeenCalled();
        expect(player.disconnectTimer).toBeUndefined();
    });
});
