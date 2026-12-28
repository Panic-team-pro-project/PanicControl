import type { ControllerLayout } from 'common/controllerLayout';
import type { GameInfo } from 'common/gameManifest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Player } from '../../src/rooms/player.js';
import { Room } from '../../src/rooms/room.js';

const manifestWithAchievements: GameInfo = {
    id: 'a',
    name: 'A',
    version: '1.0.0',
    minPlayers: 1,
    maxPlayers: 8,
    durationMinutes: 5,
    controllerComponents: ['button'],
    accessibilityFeatures: [],
    entry: { screen: 'screen.html' },
    screenUrl: '/games/a/screen.html',
    achievements: [{ id: 'first', name: 'First', description: 'Do it once' }],
};

function makePlayer(n: number, isHost = false): Player {
    return new Player(`socket-${n}`, `player-${n}`, `Player ${n}`, isHost);
}

describe('Room', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
        vi.spyOn(console, 'log').mockImplementation(() => {});
    });

    afterEach(() => {
        vi.useRealTimers();
        vi.restoreAllMocks();
    });

    it('starts empty and connected, with its code and the console socket', () => {
        const room = new Room('ABC123', 'console-socket');

        expect(room.roomCode).toBe('ABC123');
        expect(room.roomSocketId).toBe('console-socket');
        expect(room.players).toEqual([]);
        expect(room.isConnected).toBe(true);
        expect(room.lastActionTimestamp).toBe(Date.now());
    });

    it('adds a player and records the activity', () => {
        const room = new Room('ABC123', 'console-socket');
        vi.advanceTimersByTime(5_000);

        expect(room.addPlayer(makePlayer(1))).toBe(true);
        expect(room.players.map((p) => p.name)).toEqual(['Player 1']);
        expect(room.lastActionTimestamp).toBe(Date.now());
    });

    it('accepts players up to its limit, then refuses the next one', () => {
        const room = new Room('ABC123', 'console-socket', 3);

        const results = [1, 2, 3, 4].map((n) => room.addPlayer(makePlayer(n)));

        expect(results).toEqual([true, true, true, false]);
        expect(room.players).toHaveLength(3);
    });

    it('removes a player by socket ID and records the activity', () => {
        const room = new Room('ABC123', 'console-socket');
        room.addPlayer(makePlayer(1));
        room.addPlayer(makePlayer(2));
        vi.advanceTimersByTime(5_000);

        room.removePlayer('socket-1');

        expect(room.players.map((p) => p.name)).toEqual(['Player 2']);
        expect(room.lastActionTimestamp).toBe(Date.now());
    });

    it('lists the players with their ID, name, connection, host status, role and status', () => {
        const room = new Room('ABC123', 'console-socket');
        room.addPlayer(makePlayer(1, true));
        room.addPlayer(makePlayer(2));
        room.players[1]!.isConnected = false;

        // toEqual, not toMatchObject: nothing else (like the socket ID) may leak to the console
        expect(room.getPlayersInfos()).toEqual([
            {
                name: 'Player 1',
                playerId: 'player-1',
                isConnected: true,
                isHost: true,
                role: null,
                status: null,
                avatar: null,
            },
            {
                name: 'Player 2',
                playerId: 'player-2',
                isConnected: false,
                isHost: false,
                role: null,
                status: null,
                avatar: null,
            },
        ]);
    });

    it('lists the avatar of a linked account and finds the player by account', () => {
        const room = new Room('ABC123', 'console-socket');
        const linked = makePlayer(1, true);
        linked.account = { userId: 'user-1', avatar: 'avatar-03' };
        room.addPlayer(linked);
        room.addPlayer(makePlayer(2));

        expect(room.getPlayersInfos().map((info) => info.avatar)).toEqual(['avatar-03', null]);
        expect(room.findPlayerByAccount('user-1')).toBe(linked);
        expect(room.findPlayerByAccount('user-2')).toBeUndefined();
    });

    it('promotes the first player to host', () => {
        const room = new Room('ABC123', 'console-socket');
        room.addPlayer(makePlayer(1));
        room.addPlayer(makePlayer(2));

        const newHost = room.migrateHost();

        expect(newHost?.name).toBe('Player 1');
        expect(room.players[0]?.isHost).toBe(true);
        expect(room.players[1]?.isHost).toBe(false);
    });

    it('has no host to promote when the room is empty', () => {
        expect(new Room('ABC123', 'console-socket').migrateHost()).toBeUndefined();
    });

    it('starts in the lobby with no selection and no game', () => {
        const room = new Room('ABC123', 'console-socket');

        expect(room.phase).toBe('lobby');
        expect(room.selectedGameId).toBeNull();
        expect(room.game).toBeNull();
    });

    describe('moveSelection', () => {
        const ids = ['a', 'b', 'c'];

        it('selects the first game when nothing is selected', () => {
            const room = new Room('ABC123', 'console-socket');

            expect(room.moveSelection('down', ids)).toBe(true);
            expect(room.selectedGameId).toBe('a');
        });

        it('moves to the next and previous games', () => {
            const room = new Room('ABC123', 'console-socket');
            room.selectedGameId = 'a';

            expect(room.moveSelection('right', ids)).toBe(true);
            expect(room.selectedGameId).toBe('b');
            expect(room.moveSelection('down', ids)).toBe(true);
            expect(room.selectedGameId).toBe('c');
            expect(room.moveSelection('up', ids)).toBe(true);
            expect(room.selectedGameId).toBe('b');
            expect(room.moveSelection('left', ids)).toBe(true);
            expect(room.selectedGameId).toBe('a');
        });

        it('does not wrap around and reports no change at both ends', () => {
            const room = new Room('ABC123', 'console-socket');
            room.selectedGameId = 'a';
            expect(room.moveSelection('up', ids)).toBe(false);
            expect(room.selectedGameId).toBe('a');

            room.selectedGameId = 'c';
            expect(room.moveSelection('down', ids)).toBe(false);
            expect(room.selectedGameId).toBe('c');
        });

        it('stays empty when there is no game', () => {
            const room = new Room('ABC123', 'console-socket');

            expect(room.moveSelection('down', [])).toBe(false);
            expect(room.selectedGameId).toBeNull();
        });
    });

    describe('catalogue focus', () => {
        const game = { ...manifestWithAchievements };

        it('moves inside the card and back to the game when the selection changes', () => {
            const room = new Room('ABC123', 'console-socket');
            room.selectedGameId = 'a';
            room.consoleSignedIn = true;

            expect(room.moveFocus(1, game)).toBe(true);
            expect(room.catalogueFocus).toBe('achievements');
            expect(room.moveFocus(1, game)).toBe(true);
            expect(room.moveFocus(1, game)).toBe(true);
            expect(room.catalogueFocus).toBe('leaderboard');
            expect(room.moveFocus(1, game)).toBe(false);

            room.moveSelection('right', ['a', 'b']);
            expect(room.catalogueFocus).toBe('game');
        });

        it('skips the account buttons while the console is signed out', () => {
            const room = new Room('ABC123', 'console-socket');

            expect(room.moveFocus(1, game)).toBe(true);
            expect(room.moveFocus(1, game)).toBe(false);
            expect(room.catalogueFocus).toBe('achievements');
        });

        it('moves the focus back to the game when the console signs out', () => {
            const room = new Room('ABC123', 'console-socket');
            room.setConsoleSignedIn(true, game);
            room.catalogueFocus = 'favorite';

            expect(room.setConsoleSignedIn(false, game)).toBe(true);
            expect(room.catalogueFocus).toBe('game');
            expect(room.setConsoleSignedIn(false, game)).toBe(false);
        });

        it('resets the focus when a game stops', () => {
            const room = new Room('ABC123', 'console-socket');
            room.catalogueFocus = 'achievements';

            room.stopGame();

            expect(room.catalogueFocus).toBe('game');
        });
    });

    describe('game phase', () => {
        const manifest = {
            id: 'color-rush',
            name: 'Color Rush',
            version: '1.0.0',
            minPlayers: 1,
            maxPlayers: 4,
            durationMinutes: 5,
            controllerComponents: ['button' as const],
            accessibilityFeatures: [],
            entry: { screen: 'screen.html' },
            screenUrl: '/games/color-rush/screen.html',
        };

        it('starts a game and resets roles and statuses', () => {
            const room = new Room('ABC123', 'console-socket');
            room.addPlayer(makePlayer(1));
            room.players[0]!.role = 'wolf';
            room.players[0]!.status = 'alive';

            room.startGame(manifest);

            expect(room.phase).toBe('playing');
            expect(room.game).toBe(manifest);
            expect(room.players[0]).toMatchObject({ role: null, status: null });
        });

        it('stops the game, back to the lobby, and resets roles and statuses', () => {
            const room = new Room('ABC123', 'console-socket');
            room.addPlayer(makePlayer(1));
            room.startGame(manifest);
            room.players[0]!.role = 'wolf';

            room.stopGame();

            expect(room.phase).toBe('lobby');
            expect(room.game).toBeNull();
            expect(room.players[0]?.role).toBeNull();
        });

        describe('controller layout', () => {
            const globalLayout: ControllerLayout = {
                components: [{ type: 'button', id: 'go', label: 'Go' }],
            };
            const ownLayout: ControllerLayout = { components: [{ type: 'dpad', id: 'pad' }] };

            it('gives the player layout, else the global one, else nothing', () => {
                const room = new Room('ABC123', 'console-socket');
                const player = makePlayer(1);
                room.addPlayer(player);
                expect(room.layoutFor(player)).toBeNull();

                room.controllerLayout = globalLayout;
                expect(room.layoutFor(player)).toBe(globalLayout);

                player.controllerLayout = ownLayout;
                expect(room.layoutFor(player)).toBe(ownLayout);
            });

            it('clears every player layout when a global one is set', () => {
                const room = new Room('ABC123', 'console-socket');
                room.addPlayer(makePlayer(1));
                room.addPlayer(makePlayer(2));
                room.players[0]!.controllerLayout = ownLayout;

                room.setGlobalControllerLayout(globalLayout);

                expect(room.controllerLayout).toBe(globalLayout);
                expect(room.players.map((p) => p.controllerLayout)).toEqual([null, null]);
                expect(room.layoutFor(room.players[0]!)).toBe(globalLayout);
            });

            it('forgets layouts when a game starts and when it stops', () => {
                const room = new Room('ABC123', 'console-socket');
                room.addPlayer(makePlayer(1));
                room.controllerLayout = globalLayout;
                room.players[0]!.controllerLayout = ownLayout;

                room.startGame(manifest);
                expect(room.controllerLayout).toBeNull();
                expect(room.players[0]?.controllerLayout).toBeNull();

                room.setGlobalControllerLayout(globalLayout);
                room.players[0]!.controllerLayout = ownLayout;
                room.stopGame();
                expect(room.controllerLayout).toBeNull();
                expect(room.players[0]?.controllerLayout).toBeNull();
            });
        });
    });

    it('finds a player by player ID', () => {
        const room = new Room('ABC123', 'console-socket');
        room.addPlayer(makePlayer(1));

        expect(room.findPlayer('player-1')?.name).toBe('Player 1');
        expect(room.findPlayer('nobody')).toBeUndefined();
    });

    it('cancels its disconnect timer', () => {
        const room = new Room('ABC123', 'console-socket');
        const onTimeout = vi.fn();
        room.disconnectTimer = setTimeout(() => onTimeout(), 30_000);

        room.resetDisconnectTimer();
        vi.advanceTimersByTime(30_000);

        expect(onTimeout).not.toHaveBeenCalled();
        expect(room.disconnectTimer).toBeUndefined();
    });
});
