import { describe, expect, it, vi } from 'vitest';
import type { GameManifest, PlayerListInfo, TrafficEntry } from 'sdk';
import { createGameBridge } from '../../../../src/console/logic/gameBridge';
import type { BridgeConsole, GameBridgeOptions } from '../../../../src/console/logic/gameBridge';

const game = { id: 'demo', name: 'Demo' } as unknown as GameManifest;
const players: PlayerListInfo[] = [
    {
        name: 'Ada',
        playerId: 'p1',
        isConnected: true,
        isHost: true,
        role: null,
        status: null,
        avatar: null,
    },
];

function envelope(kind: string, event: string, extra: Record<string, unknown> = {}) {
    return { source: 'panic-control', version: 1, kind, event, ...extra };
}

function setup(callbacksOptions: Partial<GameBridgeOptions> = {}) {
    const target = { postMessage: vi.fn() };
    const unsubs = [vi.fn(), vi.fn(), vi.fn()];
    const callbacks: {
        action?: (playerId: string, type: string, data: unknown) => void;
        update?: (players: PlayerListInfo[]) => void;
        disconnected?: (playerId: string) => void;
    } = {};
    const sdk = {
        broadcast: vi.fn(),
        sendToPlayer: vi.fn().mockResolvedValue(undefined),
        setPlayerRole: vi.fn().mockResolvedValue(undefined),
        setPlayerStatus: vi.fn().mockResolvedValue(undefined),
        setControllerLayout: vi.fn().mockResolvedValue(undefined),
        endGame: vi.fn().mockResolvedValue(undefined),
        unlockAchievement: vi.fn().mockResolvedValue(undefined),
        measureServerLatency: vi.fn().mockResolvedValue(5),
        measureLatency: vi.fn().mockResolvedValue(5),
        onAnyAction: vi.fn((cb) => {
            callbacks.action = cb;
            return unsubs[0];
        }),
        onUpdatePlayers: vi.fn((cb) => {
            callbacks.update = cb;
            return unsubs[1];
        }),
        onDisconnectedUser: vi.fn((cb) => {
            callbacks.disconnected = cb;
            return unsubs[2];
        }),
    };
    const getPlayers = vi.fn(() => players);
    let currentTarget: typeof target | null = target;
    const bridge = createGameBridge({
        sdk: sdk as unknown as BridgeConsole,
        getTarget: () => currentTarget,
        getGame: () => game,
        getPlayers,
        ...callbacksOptions,
    });
    const send = (data: unknown, source: unknown = target) =>
        bridge.handleMessage({ source, data });
    const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
    return {
        target,
        sdk,
        unsubs,
        callbacks,
        bridge,
        getPlayers,
        send,
        flush,
        setTarget: (t: typeof target | null) => {
            currentTarget = t;
        },
    };
}

describe('game bridge', () => {
    it('ignores messages from another source, invalid envelopes and a missing target', () => {
        const t = setup();
        t.send(envelope('emit', 'broadcast_message', { payload: { type: 'x' } }), {});
        t.send({ ...envelope('emit', 'broadcast_message'), source: 'other' });
        t.send({ ...envelope('emit', 'broadcast_message'), version: 2 });
        t.send('garbage');
        t.send(envelope('event', 'broadcast_message'));
        t.send(envelope('response', 'broadcast_message', { id: '1' }));
        t.setTarget(null);
        t.send(envelope('emit', 'bridge:ready'));
        expect(t.target.postMessage).not.toHaveBeenCalled();
        expect(t.sdk.broadcast).not.toHaveBeenCalled();
    });

    it('answers every bridge:ready with a snapshot of the current players', () => {
        const t = setup();
        t.send(envelope('emit', 'bridge:ready'));
        t.send(envelope('emit', 'bridge:ready'));
        expect(t.getPlayers).toHaveBeenCalledTimes(2);
        expect(t.target.postMessage).toHaveBeenCalledTimes(2);
        expect(t.target.postMessage).toHaveBeenLastCalledWith(
            envelope('event', 'bridge:snapshot', { payload: { game, players } }),
            '*',
        );
    });

    it('refuses emits outside the allowlist with NOT_ALLOWED', async () => {
        const t = setup();
        for (const event of ['start_game', 'create_room', 'stop_game']) {
            t.send(envelope('emit', event));
        }
        expect(t.target.postMessage).toHaveBeenCalledTimes(3);
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('event', 'error', {
                payload: { code: 'NOT_ALLOWED', message: expect.any(String) },
            }),
            '*',
        );
        expect(t.sdk.broadcast).not.toHaveBeenCalled();
    });

    it('refuses requests outside the allowlist with the same id', () => {
        const t = setup();
        t.send(envelope('request', 'start_game', { id: '7', payload: {} }));
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'start_game', {
                id: '7',
                error: { code: 'NOT_ALLOWED', message: expect.any(String) },
            }),
            '*',
        );
    });

    it('relays broadcast_message to the sdk', () => {
        const t = setup();
        t.send(envelope('emit', 'broadcast_message', { payload: { type: 'hi', data: { a: 1 } } }));
        expect(t.sdk.broadcast).toHaveBeenCalledWith('hi', { a: 1 });
        expect(t.target.postMessage).not.toHaveBeenCalled();
    });

    it('rejects an invalid broadcast_message payload with INVALID_PAYLOAD', () => {
        const t = setup();
        t.send(envelope('emit', 'broadcast_message', { payload: { data: 1 } }));
        expect(t.sdk.broadcast).not.toHaveBeenCalled();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('event', 'error', {
                payload: { code: 'INVALID_PAYLOAD', message: expect.any(String) },
            }),
            '*',
        );
    });

    it('rejects an invalid request payload with a response error', () => {
        const t = setup();
        t.send(envelope('request', 'send_private_message', { id: '2', payload: { type: 'x' } }));
        expect(t.sdk.sendToPlayer).not.toHaveBeenCalled();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'send_private_message', {
                id: '2',
                error: { code: 'INVALID_PAYLOAD', message: expect.any(String) },
            }),
            '*',
        );
    });

    it('relays send_private_message and acknowledges it', async () => {
        const t = setup();
        t.send(
            envelope('request', 'send_private_message', {
                id: '3',
                payload: { playerId: 'p1', type: 'secret', data: 42 },
            }),
        );
        await t.flush();
        expect(t.sdk.sendToPlayer).toHaveBeenCalledWith('p1', 'secret', 42);
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'send_private_message', { id: '3' }),
            '*',
        );
    });

    it('forwards the error code of a failed request', async () => {
        const t = setup();
        t.sdk.sendToPlayer.mockRejectedValueOnce(
            Object.assign(new Error('Unknown player'), { code: 'PLAYER_NOT_FOUND' }),
        );
        t.send(
            envelope('request', 'send_private_message', {
                id: '4',
                payload: { playerId: 'zz', type: 'x' },
            }),
        );
        await t.flush();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'send_private_message', {
                id: '4',
                error: { code: 'PLAYER_NOT_FOUND', message: 'Unknown player' },
            }),
            '*',
        );
    });

    it('relays set_player_role and set_player_status', async () => {
        const t = setup();
        t.send(
            envelope('request', 'set_player_role', {
                id: '5',
                payload: { playerId: 'p1', role: 'wolf' },
            }),
        );
        t.send(
            envelope('request', 'set_player_status', {
                id: '6',
                payload: { playerId: 'p1', status: null },
            }),
        );
        await t.flush();
        expect(t.sdk.setPlayerRole).toHaveBeenCalledWith('p1', 'wolf');
        expect(t.sdk.setPlayerStatus).toHaveBeenCalledWith('p1', null);
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'set_player_role', { id: '5' }),
            '*',
        );
    });

    it('relays set_controller_layout with the parsed layout, with and without playerId', async () => {
        const t = setup();
        const layout = { components: [{ type: 'button', id: 'go', label: 'Go' }] };
        t.send(envelope('request', 'set_controller_layout', { id: '20', payload: { layout } }));
        t.send(
            envelope('request', 'set_controller_layout', {
                id: '21',
                payload: { layout, playerId: 'p1' },
            }),
        );
        await t.flush();
        expect(t.sdk.setControllerLayout).toHaveBeenNthCalledWith(1, layout);
        expect(t.sdk.setControllerLayout).toHaveBeenNthCalledWith(2, layout, 'p1');
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'set_controller_layout', { id: '20' }),
            '*',
        );
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'set_controller_layout', { id: '21' }),
            '*',
        );
    });

    it('rejects an invalid set_controller_layout layout or playerId', async () => {
        const t = setup();
        const layout = { components: [{ type: 'button', id: 'go', label: 'Go' }] };
        t.send(
            envelope('request', 'set_controller_layout', {
                id: '22',
                payload: { layout: { components: [{ type: 'nope', id: 'x' }] } },
            }),
        );
        t.send(
            envelope('request', 'set_controller_layout', {
                id: '23',
                payload: { layout, playerId: '' },
            }),
        );
        await t.flush();
        expect(t.sdk.setControllerLayout).not.toHaveBeenCalled();
        for (const id of ['22', '23']) {
            expect(t.target.postMessage).toHaveBeenCalledWith(
                envelope('response', 'set_controller_layout', {
                    id,
                    error: { code: 'INVALID_PAYLOAD', message: expect.any(String) },
                }),
                '*',
            );
        }
    });

    it('forwards the error code of a failed set_controller_layout', async () => {
        const t = setup();
        t.sdk.setControllerLayout.mockRejectedValueOnce(
            Object.assign(new Error('No game'), { code: 'NO_GAME_RUNNING' }),
        );
        t.send(
            envelope('request', 'set_controller_layout', {
                id: '24',
                payload: { layout: { components: [{ type: 'dpad', id: 'd' }] } },
            }),
        );
        await t.flush();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'set_controller_layout', {
                id: '24',
                error: { code: 'NO_GAME_RUNNING', message: 'No game' },
            }),
            '*',
        );
    });

    it('relays end_game with the parsed results and acknowledges it', async () => {
        const t = setup();
        const results = [
            { playerId: 'p1', won: true, score: 12 },
            { playerId: 'p2', won: false },
        ];
        t.send(envelope('request', 'end_game', { id: '30', payload: { results } }));
        await t.flush();
        expect(t.sdk.endGame).toHaveBeenCalledWith({ results });
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'end_game', { id: '30' }),
            '*',
        );
    });

    it('rejects an invalid end_game payload without relaying it', async () => {
        const t = setup();
        t.send(
            envelope('request', 'end_game', {
                id: '31',
                payload: { results: [{ playerId: 'p1', won: 'yes' }] },
            }),
        );
        await t.flush();
        expect(t.sdk.endGame).not.toHaveBeenCalled();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'end_game', {
                id: '31',
                error: { code: 'INVALID_PAYLOAD', message: expect.any(String) },
            }),
            '*',
        );
    });

    it('relays unlock_achievement and acknowledges it', async () => {
        const t = setup();
        t.send(
            envelope('request', 'unlock_achievement', {
                id: '32',
                payload: { playerId: 'p1', achievementId: 'first' },
            }),
        );
        await t.flush();
        expect(t.sdk.unlockAchievement).toHaveBeenCalledWith('p1', 'first');
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'unlock_achievement', { id: '32' }),
            '*',
        );
    });

    it('rejects an invalid unlock_achievement payload without relaying it', async () => {
        const t = setup();
        t.send(
            envelope('request', 'unlock_achievement', { id: '33', payload: { playerId: 'p1' } }),
        );
        await t.flush();
        expect(t.sdk.unlockAchievement).not.toHaveBeenCalled();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'unlock_achievement', {
                id: '33',
                error: { code: 'INVALID_PAYLOAD', message: expect.any(String) },
            }),
            '*',
        );
    });

    it('answers ping_server after measuring', async () => {
        const t = setup();
        t.send(envelope('request', 'ping_server', { id: '8', payload: {} }));
        await t.flush();
        expect(t.sdk.measureServerLatency).toHaveBeenCalled();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'ping_server', { id: '8' }),
            '*',
        );
    });

    it('answers ping_player with a latency_pong and a response', async () => {
        const t = setup();
        t.send(
            envelope('request', 'ping_player', { id: '9', payload: { playerId: 'p1', pingId: 3 } }),
        );
        await t.flush();
        expect(t.sdk.measureLatency).toHaveBeenCalledWith('p1');
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('event', 'latency_pong', { payload: { playerId: 'p1', pingId: 3 } }),
            '*',
        );
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'ping_player', { id: '9' }),
            '*',
        );
    });

    it('answers a failed ping_player with a response error and no latency_pong', async () => {
        const t = setup();
        t.sdk.measureLatency.mockRejectedValueOnce(
            Object.assign(new Error('Player gone'), { code: 'PLAYER_DISCONNECTED' }),
        );
        t.send(
            envelope('request', 'ping_player', {
                id: '10',
                payload: { playerId: 'p1', pingId: 4 },
            }),
        );
        await t.flush();
        expect(t.target.postMessage).toHaveBeenCalledTimes(1);
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'ping_player', {
                id: '10',
                error: { code: 'PLAYER_DISCONNECTED', message: 'Player gone' },
            }),
            '*',
        );
    });

    it('rejects a ping_player without a numeric pingId', async () => {
        const t = setup();
        t.send(
            envelope('request', 'ping_player', {
                id: '11',
                payload: { playerId: 'p1', pingId: 'x' },
            }),
        );
        await t.flush();
        expect(t.sdk.measureLatency).not.toHaveBeenCalled();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('response', 'ping_player', {
                id: '11',
                error: { code: 'INVALID_PAYLOAD', message: expect.any(String) },
            }),
            '*',
        );
    });

    it('reports a failed allowlisted emit as an error event, not a response', async () => {
        const t = setup();
        t.sdk.broadcast.mockImplementationOnce(() => {
            throw Object.assign(new Error('No game'), { code: 'NO_GAME_RUNNING' });
        });
        t.send(envelope('emit', 'broadcast_message', { payload: { type: 'x' } }));
        await t.flush();
        expect(t.target.postMessage).toHaveBeenCalledTimes(1);
        expect(t.target.postMessage).toHaveBeenCalledWith(
            envelope('event', 'error', {
                payload: { code: 'NO_GAME_RUNNING', message: 'No game' },
            }),
            '*',
        );
    });

    it('forwards server events to the game', () => {
        const t = setup();
        t.callbacks.action?.('p1', 'button', { pressed: true });
        t.callbacks.action?.('p1', 'tap', undefined);
        t.callbacks.update?.(players);
        t.callbacks.disconnected?.('p1');
        const calls = t.target.postMessage.mock.calls.map((c) => c[0]);
        expect(calls).toEqual([
            envelope('event', 'player_action', {
                payload: { playerId: 'p1', type: 'button', data: { pressed: true } },
            }),
            envelope('event', 'player_action', { payload: { playerId: 'p1', type: 'tap' } }),
            envelope('event', 'update_players', { payload: players }),
            envelope('event', 'disconnected_user', { payload: { playerId: 'p1' } }),
        ]);
        expect(t.target.postMessage.mock.calls.every((c) => c[1] === '*')).toBe(true);
    });

    it('stops everything after dispose', async () => {
        const t = setup();
        let release: () => void = () => undefined;
        t.sdk.sendToPlayer.mockReturnValueOnce(new Promise<void>((r) => (release = r)));
        t.send(
            envelope('request', 'send_private_message', {
                id: '10',
                payload: { playerId: 'p1', type: 'x' },
            }),
        );

        t.bridge.dispose();
        t.bridge.dispose();
        t.unsubs.forEach((u) => expect(u).toHaveBeenCalledTimes(1));

        release();
        await t.flush();
        t.send(envelope('emit', 'bridge:ready'));
        t.callbacks.action?.('p1', 'x', 1);
        t.callbacks.update?.(players);
        t.callbacks.disconnected?.('p1');
        expect(t.target.postMessage).not.toHaveBeenCalled();
    });
});

describe('game bridge watchdog support', () => {
    const notAllowed = (t: ReturnType<typeof setup>) =>
        t.target.postMessage.mock.calls.some(([m]) => JSON.stringify(m).includes('NOT_ALLOWED'));

    it('posts bridge:ping as an event to the game, nothing after dispose', () => {
        const t = setup();
        t.bridge.ping();
        expect(t.target.postMessage).toHaveBeenCalledWith(
            expect.objectContaining({ kind: 'event', event: 'bridge:ping' }),
            '*',
        );
        t.target.postMessage.mockClear();
        t.bridge.dispose();
        t.bridge.ping();
        expect(t.target.postMessage).not.toHaveBeenCalled();
    });

    it('does nothing on ping without a target', () => {
        const t = setup();
        t.setTarget(null);
        t.bridge.ping();
        expect(t.target.postMessage).not.toHaveBeenCalled();
    });

    it('calls onReady after the snapshot is posted', async () => {
        const order: string[] = [];
        const onReady = vi.fn(() => order.push('ready'));
        const t = setup({ onReady });
        t.target.postMessage.mockImplementation(() => order.push('post'));
        t.send(envelope('emit', 'bridge:ready'));
        await t.flush();
        expect(onReady).toHaveBeenCalledTimes(1);
        expect(order).toEqual(['post', 'ready']);
    });

    it('calls onPong without answering', async () => {
        const onPong = vi.fn();
        const t = setup({ onPong });
        t.send(envelope('emit', 'bridge:pong'));
        await t.flush();
        expect(onPong).toHaveBeenCalledTimes(1);
        expect(t.target.postMessage).not.toHaveBeenCalled();
    });

    it('forwards a valid bridge:error with the parsed payload', async () => {
        const onGameError = vi.fn();
        const t = setup({ onGameError });
        t.send(
            envelope('emit', 'bridge:error', {
                payload: { message: 'x'.repeat(5000), stack: 'at foo' },
            }),
        );
        await t.flush();
        expect(onGameError).toHaveBeenCalledTimes(1);
        const arg = onGameError.mock.calls[0]?.[0];
        expect(arg.stack).toBe('at foo');
        expect(arg.message.length).toBeLessThan(5000);
        expect(arg.message.startsWith('xxx')).toBe(true);
    });

    it('ignores an invalid bridge:error without answering', async () => {
        const onGameError = vi.fn();
        const t = setup({ onGameError });
        t.send(envelope('emit', 'bridge:error', { payload: { message: '' } }));
        t.send(envelope('emit', 'bridge:error', { payload: 'boom' }));
        t.send(envelope('emit', 'bridge:error'));
        await t.flush();
        expect(onGameError).not.toHaveBeenCalled();
        expect(notAllowed(t)).toBe(false);
        expect(t.target.postMessage).not.toHaveBeenCalled();
    });

    it('ignores pong and error from another source', async () => {
        const onPong = vi.fn();
        const onGameError = vi.fn();
        const t = setup({ onPong, onGameError });
        t.send(envelope('emit', 'bridge:pong'), {});
        t.send(envelope('emit', 'bridge:error', { payload: { message: 'x' } }), {});
        await t.flush();
        expect(onPong).not.toHaveBeenCalled();
        expect(onGameError).not.toHaveBeenCalled();
    });

    it('still refuses stop_game from a game', async () => {
        const t = setup();
        t.send(envelope('emit', 'stop_game'));
        t.send(envelope('request', 'stop_game', { id: '1' }));
        await t.flush();
        const codes = t.target.postMessage.mock.calls.filter(([m]) =>
            JSON.stringify(m).includes('NOT_ALLOWED'),
        );
        expect(codes).toHaveLength(2);
    });

    describe('traffic journal', () => {
        function traced(opts: Partial<GameBridgeOptions> = {}) {
            const entries: TrafficEntry[] = [];
            const t = setup({ onTraffic: (e) => entries.push(e), ...opts });
            return { t, entries };
        }

        it('logs a valid emit and a request as incoming entries', async () => {
            const { t, entries } = traced();
            t.send(envelope('emit', 'broadcast_message', { payload: { type: 'x' } }));
            t.send(
                envelope('request', 'set_player_role', {
                    id: '7',
                    payload: { playerId: 'p1', role: null },
                }),
            );
            await t.flush();
            const incoming = entries.filter((e) => e.direction === 'in');
            expect(incoming[0]).toMatchObject({
                event: 'broadcast_message',
                data: { kind: 'emit', payload: { type: 'x' } },
            });
            expect(incoming[1]).toMatchObject({
                event: 'set_player_role',
                data: { kind: 'request', id: '7' },
            });
        });

        it('logs the response and the forwarded player actions as outgoing entries', async () => {
            const { t, entries } = traced();
            t.send(envelope('request', 'broadcast_message', { id: '3', payload: { type: 'x' } }));
            await t.flush();
            t.callbacks.action?.('p1', 'jump', { power: 2 });
            const out = entries.filter((e) => e.direction === 'out');
            expect(out[0]).toMatchObject({
                event: 'broadcast_message',
                data: { kind: 'response', id: '3' },
            });
            expect(out[1]).toMatchObject({
                event: 'player_action',
                data: { kind: 'event', payload: { playerId: 'p1', type: 'jump' } },
            });
        });

        it('logs a game error as an incoming entry', async () => {
            const { t, entries } = traced();
            t.send(envelope('emit', 'bridge:error', { payload: { message: 'boom' } }));
            await t.flush();
            expect(entries).toHaveLength(1);
            expect(entries[0]).toMatchObject({ direction: 'in', event: 'bridge:error' });
        });

        it('logs a refused event and the error sent back', () => {
            const { t, entries } = traced();
            t.send(envelope('emit', 'stop_game'));
            expect(entries.map((e) => [e.direction, e.event])).toEqual([
                ['in', 'stop_game'],
                ['out', 'error'],
            ]);
        });

        it('logs nothing for an invalid envelope, another source, a missing target or after dispose', () => {
            const { t, entries } = traced();
            t.send({ nope: true });
            t.send(envelope('emit', 'broadcast_message', { payload: { type: 'x' } }), {});
            t.setTarget(null);
            t.send(envelope('emit', 'broadcast_message', { payload: { type: 'x' } }));
            t.bridge.ping();
            expect(entries).toHaveLength(0);
            t.setTarget(t.target);
            t.bridge.dispose();
            t.send(envelope('emit', 'broadcast_message', { payload: { type: 'x' } }));
            t.callbacks.action?.('p1', 'jump', undefined);
            expect(entries).toHaveLength(0);
        });

        it('excludes ping and pong traffic while the relay still works', async () => {
            const { t, entries } = traced();
            t.send(envelope('request', 'ping_server', { id: '1' }));
            t.send(
                envelope('request', 'ping_player', {
                    id: '2',
                    payload: { playerId: 'p1', pingId: 4 },
                }),
            );
            t.send(envelope('emit', 'bridge:pong'));
            t.bridge.ping();
            await t.flush();
            expect(t.sdk.measureServerLatency).toHaveBeenCalled();
            expect(t.sdk.measureLatency).toHaveBeenCalledWith('p1');
            expect(t.target.postMessage).toHaveBeenCalled();
            const events = entries.map((e) => e.event);
            for (const ignored of [
                'ping_server',
                'ping_player',
                'latency_pong',
                'bridge:ping',
                'bridge:pong',
            ]) {
                expect(events).not.toContain(ignored);
            }
            expect(entries).toHaveLength(0);
        });

        it('rate-limits a burst of identical player actions', () => {
            vi.useFakeTimers();
            try {
                vi.setSystemTime(1_000_000);
                const { t, entries } = traced();
                for (let i = 0; i < 20; i++) t.callbacks.action?.('p1', 'jump', i);
                expect(entries).toHaveLength(10);
                expect(t.target.postMessage).toHaveBeenCalledTimes(20);
            } finally {
                vi.useRealTimers();
            }
        });

        it('keeps relaying when the journal callback throws', () => {
            const { t } = traced({
                onTraffic: () => {
                    throw new Error('journal bug');
                },
            });
            expect(() => t.callbacks.action?.('p1', 'jump', 1)).not.toThrow();
            expect(t.target.postMessage).toHaveBeenCalledTimes(1);
        });
    });
});
