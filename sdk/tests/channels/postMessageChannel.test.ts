import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PostMessageChannel } from '../../src/channels/postMessageChannel.js';
import type { BridgeWindow } from '../../src/channels/postMessageChannel.types.js';
import { ConsoleSDK, ControllerSDK, PanicControlError } from '../../src/index.js';
import type { ControllerSDKOptions, TrafficEntry } from '../../src/index.js';

type Handler = (event: MessageEvent) => void;
type AnyHandler = (event: never) => void;

function createFakeWindow() {
    const handlers = new Map<string, AnyHandler>();
    const parent = { postMessage: vi.fn() };
    const win = {
        parent,
        addEventListener: vi.fn((type: string, fn: AnyHandler) => {
            handlers.set(type, fn);
        }),
        removeEventListener: vi.fn((type: string, fn: AnyHandler) => {
            if (handlers.get(type) === fn) handlers.delete(type);
        }),
    };
    const deliver = (data: unknown, source: unknown = parent): void => {
        (handlers.get('message') as Handler | undefined)?.({ data, source } as MessageEvent);
    };
    const dispatchWindowEvent = (type: 'error' | 'unhandledrejection', event: object): void => {
        (handlers.get(type) as ((e: object) => void) | undefined)?.(event);
    };
    return {
        win,
        parent,
        deliver,
        dispatchWindowEvent,
        hasHandler: () => handlers.has('message'),
        hasWindowHandler: (type: string) => handlers.has(type),
    };
}

const envelope = (extra: Record<string, unknown>) => ({
    source: 'panic-control',
    version: 1,
    ...extra,
});

const manifest = { id: 'demo', name: 'Demo' };
const players = [
    {
        name: 'A',
        playerId: 'p1',
        isConnected: true,
        isHost: true,
        role: null,
        status: null,
        avatar: null,
    },
];
const snapshot = () => ({ game: manifest, players });
const snapshotMessage = (payload: unknown) =>
    envelope({ kind: 'event', event: 'bridge:snapshot', payload });

describe('PostMessageChannel', () => {
    let fake: ReturnType<typeof createFakeWindow>;

    const create = (options: { parentOrigin?: string; requestTimeoutMs?: number } = {}) =>
        new PostMessageChannel({ window: fake.win as unknown as BridgeWindow, ...options });

    beforeEach(() => {
        vi.useFakeTimers();
        fake = createFakeWindow();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('sends bridge:ready after construction', () => {
        create();
        expect(fake.parent.postMessage).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);

        expect(fake.parent.postMessage).toHaveBeenCalledWith(
            envelope({ kind: 'emit', event: 'bridge:ready' }),
            '*',
        );
    });

    it('does not send bridge:ready when disconnected first', () => {
        const channel = create();
        channel.disconnect();
        vi.advanceTimersByTime(1);

        expect(fake.parent.postMessage).not.toHaveBeenCalled();
    });

    it('emit posts a full envelope with payload, and respects parentOrigin', () => {
        const channel = create({ parentOrigin: 'https://host.test' });

        channel.emit('broadcast_message', { a: 1 });
        channel.emit('ping_server');

        expect(fake.parent.postMessage).toHaveBeenNthCalledWith(
            1,
            envelope({ kind: 'emit', event: 'broadcast_message', payload: { a: 1 } }),
            'https://host.test',
        );
        expect(fake.parent.postMessage).toHaveBeenNthCalledWith(
            2,
            envelope({ kind: 'emit', event: 'ping_server' }),
            'https://host.test',
        );
    });

    it('posts only the first argument and warns about the others', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const channel = create();

        channel.emit('broadcast_message', { a: 1 }, { b: 2 });

        expect(fake.parent.postMessage).toHaveBeenCalledWith(
            envelope({ kind: 'emit', event: 'broadcast_message', payload: { a: 1 } }),
            '*',
        );
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    it('dispatches received events to listeners, until unsubscribed', () => {
        const channel = create();
        const handler = vi.fn();
        const off = channel.on('game_message', handler);

        fake.deliver(envelope({ kind: 'event', event: 'game_message', payload: { x: 1 } }));
        off();
        fake.deliver(envelope({ kind: 'event', event: 'game_message', payload: { x: 2 } }));

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler).toHaveBeenCalledWith({ x: 1 });
    });

    it('resolves a request when its response arrives', async () => {
        const channel = create();
        const promise = channel.request('broadcast_message', { a: 1 });
        const sent = fake.parent.postMessage.mock.calls[0]?.[0];

        expect(sent).toMatchObject({
            kind: 'request',
            event: 'broadcast_message',
            payload: { a: 1 },
        });
        fake.deliver(envelope({ kind: 'response', event: 'broadcast_message', id: sent.id }));

        await expect(promise).resolves.toBeUndefined();
    });

    it('posts a set_controller_layout request and resolves on its response', async () => {
        const channel = create();
        const layout = { components: [{ type: 'button', id: 'a', label: 'A' }] };
        const promise = channel.request('set_controller_layout', { layout });
        const sent = fake.parent.postMessage.mock.calls[0]?.[0];

        expect(sent).toMatchObject({
            kind: 'request',
            event: 'set_controller_layout',
            payload: { layout },
        });
        fake.deliver(envelope({ kind: 'response', event: 'set_controller_layout', id: sent.id }));

        await expect(promise).resolves.toBeUndefined();
    });

    it('rejects a request with the error of the response', async () => {
        const channel = create();
        const promise = channel.request('broadcast_message');
        const sent = fake.parent.postMessage.mock.calls[0]?.[0];

        fake.deliver(
            envelope({
                kind: 'response',
                event: 'broadcast_message',
                id: sent.id,
                error: { code: 'NOT_HOST', message: 'nope' },
            }),
        );

        await expect(promise).rejects.toMatchObject({ code: 'NOT_HOST', message: 'nope' });
        await expect(promise).rejects.toBeInstanceOf(PanicControlError);
    });

    it('rejects a request with TIMEOUT when nothing answers', async () => {
        const channel = create();
        const promise = channel.request('broadcast_message', {}, 100);
        const assertion = expect(promise).rejects.toMatchObject({ code: 'TIMEOUT' });

        await vi.advanceTimersByTimeAsync(100);
        await assertion;

        // late answer is ignored
        const sent = fake.parent.postMessage.mock.calls[0]?.[0];
        expect(() =>
            fake.deliver(envelope({ kind: 'response', event: 'broadcast_message', id: sent.id })),
        ).not.toThrow();
    });

    it('ignores messages that do not come from the parent', () => {
        const channel = create();
        const handler = vi.fn();
        channel.on('game_message', handler);

        fake.deliver(envelope({ kind: 'event', event: 'game_message' }), { other: true });

        expect(handler).not.toHaveBeenCalled();
    });

    it('ignores malformed messages', () => {
        const channel = create();
        const handler = vi.fn();
        channel.on('game_message', handler);

        fake.deliver({ source: 'other', version: 1, kind: 'event', event: 'game_message' });
        fake.deliver({ source: 'panic-control', version: 2, kind: 'event', event: 'game_message' });
        fake.deliver('junk');
        fake.deliver(null);
        fake.deliver(envelope({ kind: 'emit', event: 'game_message' }));
        fake.deliver(envelope({ kind: 'request', id: '1', event: 'game_message' }));

        expect(handler).not.toHaveBeenCalled();
    });

    it('ignores a response with an unknown id', async () => {
        const channel = create();
        const promise = channel.request('broadcast_message', {}, 100);
        const assertion = expect(promise).rejects.toMatchObject({ code: 'TIMEOUT' });

        fake.deliver(envelope({ kind: 'response', event: 'broadcast_message', id: 'unknown' }));
        await vi.advanceTimersByTimeAsync(100);

        await assertion;
    });

    describe('snapshot', () => {
        it('connects and dispatches the state, without id nor player_state', () => {
            const channel = create();
            const order: string[] = [];
            const payloads: Record<string, unknown> = {};
            for (const event of ['connect', 'game_started', 'update_players', 'player_state']) {
                channel.on(event, (data: unknown) => {
                    order.push(event);
                    payloads[event] = data;
                });
            }

            fake.deliver(snapshotMessage(snapshot()));

            expect(order).toEqual(['connect', 'game_started', 'update_players']);
            expect(channel.id).toBeUndefined();
            expect(payloads['game_started']).toEqual(manifest);
            expect(payloads['update_players']).toEqual(players);
        });

        it('a second snapshot fires the derived events again but not connect', () => {
            const channel = create();
            const counts: Record<string, number> = {};
            for (const event of ['connect', 'bridge:snapshot', 'game_started', 'update_players']) {
                channel.on(event, () => {
                    counts[event] = (counts[event] ?? 0) + 1;
                });
            }

            fake.deliver(snapshotMessage(snapshot()));
            fake.deliver(snapshotMessage(snapshot()));

            expect(counts).toEqual({
                connect: 1,
                'bridge:snapshot': 2,
                game_started: 2,
                update_players: 2,
            });
        });

        it('ignores an invalid snapshot', () => {
            const channel = create();
            const connect = vi.fn();
            channel.on('connect', connect);

            fake.deliver(snapshotMessage({ game: 1, players: [] }));

            expect(connect).not.toHaveBeenCalled();
            expect(channel.id).toBeUndefined();
        });
    });

    describe('events reserved to the platform', () => {
        it('rejects a request without posting', async () => {
            const channel = create();

            await expect(channel.request('start_game')).rejects.toMatchObject({
                code: 'NOT_ALLOWED',
            });
            expect(fake.parent.postMessage).not.toHaveBeenCalled();
        });

        it('emit posts nothing and notifies the error listeners', async () => {
            const channel = create();
            const onError = vi.fn();
            const entries: TrafficEntry[] = [];
            channel.onTraffic((entry) => entries.push(entry));
            channel.on('error', onError);

            channel.emit('create_room');
            expect(onError).not.toHaveBeenCalled();
            await Promise.resolve();

            expect(fake.parent.postMessage).not.toHaveBeenCalled();
            expect(entries).toEqual([]);
            expect(onError).toHaveBeenCalledWith({
                code: 'NOT_ALLOWED',
                message:
                    'NOT_ALLOWED: "create_room" is reserved to the platform and cannot be sent from a game',
            });
        });

        it('emit refuses controller-only events', async () => {
            const channel = create();
            const onError = vi.fn();
            channel.on('error', onError);

            channel.emit('send_action', { a: 1 });
            await Promise.resolve();

            expect(fake.parent.postMessage).not.toHaveBeenCalled();
            expect(onError).toHaveBeenCalledWith(expect.objectContaining({ code: 'NOT_ALLOWED' }));
        });

        it('emit does not notify when disconnected before the microtask', async () => {
            const channel = create();
            const onError = vi.fn();
            channel.on('error', onError);

            channel.emit('create_room');
            channel.disconnect();
            await Promise.resolve();

            expect(onError).not.toHaveBeenCalled();
        });

        it('waitFor rejects with the NOT_ALLOWED message', async () => {
            const channel = create();

            await expect(
                channel.waitFor('room_created', () => channel.emit('create_room'), 'timeout'),
            ).rejects.toThrow('NOT_ALLOWED');
        });
    });

    describe('waitFor', () => {
        it('resolves with the success event data', async () => {
            const channel = create();
            const promise = channel.waitFor<{ n: number }>(
                'ok_event',
                () => channel.emit('broadcast_message'),
                'timeout',
            );

            fake.deliver(envelope({ kind: 'event', event: 'ok_event', payload: { n: 1 } }));

            await expect(promise).resolves.toEqual({ n: 1 });
        });

        it('rejects with the message of the error event', async () => {
            const channel = create();
            const promise = channel.waitFor('ok_event', () => undefined, 'timeout');

            fake.deliver(envelope({ kind: 'event', event: 'error', payload: { message: 'bad' } }));

            await expect(promise).rejects.toThrow('bad');
        });

        it('rejects with the timeout message after 5 s', async () => {
            const channel = create();
            const promise = channel.waitFor('ok_event', () => undefined, 'too slow');
            const assertion = expect(promise).rejects.toThrow('too slow');

            await vi.advanceTimersByTimeAsync(5000);

            await assertion;
        });
    });

    describe('disconnect', () => {
        it('rejects pending requests, fires disconnect after a connect, removes the listener', async () => {
            const channel = create();
            const onDisconnect = vi.fn();
            channel.on('disconnect', onDisconnect);
            fake.deliver(snapshotMessage(snapshot()));
            const promise = channel.request('broadcast_message');

            channel.disconnect();
            channel.disconnect();

            await expect(promise).rejects.toMatchObject({ code: 'DISCONNECTED' });
            expect(onDisconnect).toHaveBeenCalledTimes(1);
            expect(onDisconnect).toHaveBeenCalledWith('client disconnect');
            expect(fake.hasHandler()).toBe(false);
            expect(channel.id).toBeUndefined();
        });

        it('does not fire disconnect when never connected', () => {
            const channel = create();
            const onDisconnect = vi.fn();
            channel.on('disconnect', onDisconnect);

            channel.disconnect();

            expect(onDisconnect).not.toHaveBeenCalled();
        });
    });

    it('reports out, in and system entries to onTraffic', async () => {
        const channel = create();
        const entries: TrafficEntry[] = [];
        channel.onTraffic((entry) => entries.push(entry));

        channel.emit('broadcast_message', { a: 1 });
        fake.deliver(envelope({ kind: 'event', event: 'game_message', payload: 'hi' }));
        fake.deliver(snapshotMessage(snapshot()));
        channel.disconnect();

        expect(entries.map((e) => [e.direction, e.event])).toEqual([
            ['out', 'broadcast_message'],
            ['in', 'game_message'],
            ['system', 'connect'],
            ['in', 'bridge:snapshot'],
            ['system', 'disconnect'],
        ]);
        expect(entries[0]?.data).toEqual({ a: 1 });
        expect(entries[1]?.data).toBe('hi');
    });
});

describe('SDK inside an iframe', () => {
    let fake: ReturnType<typeof createFakeWindow>;

    beforeEach(() => {
        vi.useFakeTimers();
        fake = createFakeWindow();
        vi.stubGlobal('window', fake.win);
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('ConsoleSDK uses the bridge: ready, snapshot, callbacks', () => {
        const sdk = new ConsoleSDK();
        const onStarted = vi.fn();
        const onPlayers = vi.fn();
        sdk.onGameStarted(onStarted);
        sdk.onUpdatePlayers(onPlayers);
        vi.advanceTimersByTime(1);

        expect(fake.parent.postMessage).toHaveBeenCalledWith(
            envelope({ kind: 'emit', event: 'bridge:ready' }),
            '*',
        );

        fake.deliver(snapshotMessage(snapshot()));

        expect(onStarted).toHaveBeenCalledWith(manifest);
        expect(onPlayers).toHaveBeenCalledWith(players);
        expect(sdk.game).toEqual(manifest);
    });

    it('ConsoleSDK.createRoom rejects with NOT_ALLOWED text and posts nothing', async () => {
        const sdk = new ConsoleSDK();

        await expect(sdk.createRoom()).rejects.toThrow('NOT_ALLOWED');
        expect(fake.parent.postMessage).not.toHaveBeenCalled();
    });

    it('ControllerSDK never picks the bridge automatically', () => {
        expect(() => new ControllerSDK({} as ControllerSDKOptions)).toThrow(
            'ControllerSDK needs either serverUrl or channel',
        );
        expect(fake.parent.postMessage).not.toHaveBeenCalled();
    });

    it('does not pick the bridge when serverUrl is not given and not in an iframe', () => {
        vi.stubGlobal('window', { ...fake.win, parent: undefined });
        // window.parent undefined: not an iframe
        expect(() => new ConsoleSDK()).toThrow('ConsoleSDK needs either serverUrl or channel');
    });
});

describe('SDK in a top-level window', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('throws the usual error when window.parent is the window itself', () => {
        const win = { ...createFakeWindow().win, parent: undefined as unknown };
        win.parent = win;
        vi.stubGlobal('window', win);

        expect(() => new ConsoleSDK()).toThrow('ConsoleSDK needs either serverUrl or channel');
    });
});

describe('SDK without window', () => {
    it('keeps the error when neither serverUrl nor channel is given', () => {
        expect(() => new ConsoleSDK()).toThrow('ConsoleSDK needs either serverUrl or channel');
        expect(() => new ControllerSDK({} as ControllerSDKOptions)).toThrow(
            'ControllerSDK needs either serverUrl or channel',
        );
    });
});

describe('PostMessageChannel watchdog', () => {
    let fake: ReturnType<typeof createFakeWindow>;

    const create = () => new PostMessageChannel({ window: fake.win as unknown as BridgeWindow });
    const posted = (event: string) =>
        fake.parent.postMessage.mock.calls
            .map(([message]) => message as { event: string; payload?: unknown })
            .filter((message) => message.event === event);

    beforeEach(() => {
        vi.useFakeTimers();
        fake = createFakeWindow();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('answers bridge:ping from the parent with bridge:pong', () => {
        create();

        fake.deliver(envelope({ kind: 'event', event: 'bridge:ping' }));

        expect(fake.parent.postMessage).toHaveBeenCalledWith(
            { source: 'panic-control', version: 1, kind: 'emit', event: 'bridge:pong' },
            '*',
        );
    });

    it('ignores a ping from another source', () => {
        create();

        fake.deliver(envelope({ kind: 'event', event: 'bridge:ping' }), {});

        expect(posted('bridge:pong')).toHaveLength(0);
    });

    it('does not forward the ping to listeners', () => {
        const channel = create();
        const listener = vi.fn();
        channel.on('bridge:ping', listener);

        fake.deliver(envelope({ kind: 'event', event: 'bridge:ping' }));

        expect(listener).not.toHaveBeenCalled();
    });

    it('reports an uncaught error with its message and stack', () => {
        create();

        fake.dispatchWindowEvent('error', {
            message: 'boom',
            error: new Error('boom', { cause: 1 }),
        });

        const [report] = posted('bridge:error');
        expect(report?.payload).toMatchObject({ message: 'boom' });
        expect((report?.payload as { stack: string }).stack).toContain('Error: boom');
    });

    it('reports an error without a stack without a stack key', () => {
        create();

        fake.dispatchWindowEvent('error', { message: 'Script error.', error: null });

        const [report] = posted('bridge:error');
        expect(report?.payload).toEqual({ message: 'Script error.' });
    });

    it('uses a default message when the error has none', () => {
        create();

        fake.dispatchWindowEvent('error', { message: '' });

        expect(posted('bridge:error')[0]?.payload).toEqual({ message: 'Unknown error' });
    });

    it('reports an unhandled rejection with an Error', () => {
        create();

        fake.dispatchWindowEvent('unhandledrejection', { reason: new TypeError('nope') });

        const [report] = posted('bridge:error');
        expect(report?.payload).toMatchObject({ message: 'nope' });
        expect((report?.payload as { stack: string }).stack).toContain('nope');
    });

    it('reports an unhandled rejection with a non-Error reason', () => {
        create();

        fake.dispatchWindowEvent('unhandledrejection', { reason: 'plain text' });

        expect(posted('bridge:error')[0]?.payload).toEqual({ message: 'plain text' });
    });

    it('truncates a long message and stack', () => {
        create();
        const error = new Error('x');
        error.stack = 's'.repeat(10_000);

        fake.dispatchWindowEvent('error', { message: 'm'.repeat(2000), error });

        const payload = posted('bridge:error')[0]?.payload as { message: string; stack: string };
        expect(payload.message).toHaveLength(500);
        expect(payload.stack).toHaveLength(4000);
    });

    it('sends at most 10 reports per 10 seconds', () => {
        create();

        for (let i = 0; i < 11; i++) {
            fake.dispatchWindowEvent('error', { message: `e${i}` });
        }
        expect(posted('bridge:error')).toHaveLength(10);

        vi.advanceTimersByTime(10_000);
        fake.dispatchWindowEvent('error', { message: 'later' });

        expect(posted('bridge:error')).toHaveLength(11);
        expect(posted('bridge:error')[10]?.payload).toEqual({ message: 'later' });
    });

    it('stops reporting and answering after disconnect', () => {
        const channel = create();

        channel.disconnect();
        fake.dispatchWindowEvent('error', { message: 'late' });
        fake.dispatchWindowEvent('unhandledrejection', { reason: 'late' });
        fake.deliver(envelope({ kind: 'event', event: 'bridge:ping' }));

        expect(fake.hasWindowHandler('error')).toBe(false);
        expect(fake.hasWindowHandler('unhandledrejection')).toBe(false);
        expect(posted('bridge:error')).toHaveLength(0);
        expect(posted('bridge:pong')).toHaveLength(0);
    });
});
