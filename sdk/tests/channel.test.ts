import { describe, expect, it, vi } from 'vitest';
import eventsCodes from 'common';
import { ConsoleSDK, ControllerSDK, PanicControlError } from '../src/index.js';
import type { Channel, TrafficEntry } from '../src/index.js';

const { ClientEvents, ServerEvents } = eventsCodes;

const { io } = vi.hoisted(() => ({ io: vi.fn() }));

vi.mock('socket.io-client', () => ({ io }));

type Handler = (...args: unknown[]) => void;

// A transport that is not a socket
class FakeChannel implements Channel {
    id: string | undefined = 'fake-channel';
    emitted: unknown[][] = [];
    requests: unknown[][] = [];
    trafficListeners: ((entry: TrafficEntry) => void)[] = [];
    disconnect = vi.fn();
    private listeners = new Map<string, Handler[]>();

    emit(event: string, ...args: unknown[]): void {
        this.emitted.push([event, ...args]);
    }

    on<T extends unknown[]>(event: string, handler: (...args: T) => void): () => void {
        const listener = handler as Handler;
        this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener]);

        return () => {
            this.listeners.set(
                event,
                (this.listeners.get(event) ?? []).filter((l) => l !== listener),
            );
        };
    }

    // What the next requests get: resolved by default, set to a pending or rejected promise
    answer: () => Promise<void> = () => Promise.resolve();

    request(event: string, payload?: unknown): Promise<void> {
        this.requests.push([event, payload]);

        return this.answer();
    }

    waitFor<T>(successEvent: string, send: () => void): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            const offSuccess = this.on<[T]>(successEvent, (data) => {
                offSuccess();
                offError();
                resolve(data);
            });
            const offError = this.on<[{ message: string }]>(ClientEvents.ERROR, (error) => {
                offSuccess();
                offError();
                reject(new Error(error.message));
            });
            send();
        });
    }

    onTraffic(listener: (entry: TrafficEntry) => void): () => void {
        this.trafficListeners.push(listener);

        return () => {
            this.trafficListeners = this.trafficListeners.filter((l) => l !== listener);
        };
    }

    // Simulates the platform sending an event
    receive(event: string, ...args: unknown[]): void {
        for (const listener of [...(this.listeners.get(event) ?? [])]) listener(...args);
    }
}

describe('ConsoleSDK with a provided channel', () => {
    it('does not open a socket', () => {
        new ConsoleSDK({ channel: new FakeChannel() });

        expect(io).not.toHaveBeenCalled();
    });

    it('creates a room through the channel', async () => {
        const channel = new FakeChannel();
        const sdk = new ConsoleSDK({ channel });

        const created = sdk.createRoom();
        channel.receive(ClientEvents.ROOM_CREATED, { roomCode: 'ABC123' });

        await expect(created).resolves.toBe('ABC123');
        expect(sdk.roomCode).toBe('ABC123');
        expect(channel.emitted).toEqual([[ServerEvents.CREATE_ROOM]]);
    });

    it('rejects when the channel reports an error', async () => {
        const channel = new FakeChannel();
        const sdk = new ConsoleSDK({ channel });

        const created = sdk.createRoom();
        channel.receive(ClientEvents.ERROR, { message: 'nope' });

        await expect(created).rejects.toThrow('nope');
    });

    it('sends a private message as a request on the channel', async () => {
        const channel = new FakeChannel();
        const sdk = new ConsoleSDK({ channel });

        await sdk.sendToPlayer('p1', 'hello', 'hi');

        expect(channel.requests).toEqual([
            [ServerEvents.SEND_PRIVATE_MESSAGE, { playerId: 'p1', type: 'hello', data: 'hi' }],
        ]);
    });

    it('delivers channel events to listeners and connection events', () => {
        const channel = new FakeChannel();
        const sdk = new ConsoleSDK({ channel });
        const onGame = vi.fn();
        const onConnect = vi.fn();
        const onDisconnect = vi.fn();
        sdk.onGameStopped(onGame);
        sdk.onConnect(onConnect);
        sdk.onDisconnect(onDisconnect);

        channel.receive(ClientEvents.GAME_STOPPED);
        channel.receive('connect');
        channel.receive('disconnect', 'transport close');

        expect(onGame).toHaveBeenCalledOnce();
        expect(onConnect).toHaveBeenCalledOnce();
        expect(onDisconnect).toHaveBeenCalledWith('transport close');
    });

    it('throws when neither serverUrl nor channel is given', () => {
        expect(() => new ConsoleSDK({} as never)).toThrow(
            'ConsoleSDK needs either serverUrl or channel',
        );
    });

    it('rejects an in-flight server latency measure with DISCONNECTED on disconnect', async () => {
        const channel = new FakeChannel();
        channel.answer = () => new Promise<void>(() => {});
        const sdk = new ConsoleSDK({ channel });

        const measure = sdk.measureServerLatency();
        sdk.disconnect();

        await expect(measure).rejects.toMatchObject({ code: 'DISCONNECTED' });
        expect(channel.requests[0]?.[0]).toBe(ServerEvents.PING_SERVER);
    });

    it('closes the provided channel on disconnect', () => {
        const channel = new FakeChannel();

        new ConsoleSDK({ channel }).disconnect();

        expect(channel.disconnect).toHaveBeenCalledOnce();
    });

    it('relays the traffic reported by the channel', () => {
        const channel = new FakeChannel();
        const sdk = new ConsoleSDK({ channel });
        const callback = vi.fn();
        const off = sdk.onTraffic(callback);
        const entry: TrafficEntry = { direction: 'in', event: 'x', data: 1, time: 0 };

        expect(channel.trafficListeners).toHaveLength(1);
        channel.trafficListeners[0]?.(entry);
        off();

        expect(callback).toHaveBeenCalledWith(entry);
        expect(channel.trafficListeners).toHaveLength(0);
    });
});

describe('ControllerSDK with a provided channel', () => {
    it('does not open a socket', () => {
        new ControllerSDK({ channel: new FakeChannel() });

        expect(io).not.toHaveBeenCalled();
    });

    it('keeps the playerId of a previous session', () => {
        const sdk = new ControllerSDK({ channel: new FakeChannel(), playerId: 'old' });

        expect(sdk.playerId).toBe('old');
    });

    it('joins a room through the channel', async () => {
        const channel = new FakeChannel();
        const sdk = new ControllerSDK({ channel });

        const joined = sdk.joinRoom('ABC123', 'Ana');
        channel.receive(ClientEvents.PLAYER_JOINED, { playerId: 'p1', isHost: true });

        await expect(joined).resolves.toBe('p1');
        expect(sdk.playerId).toBe('p1');
        expect(sdk.isHost).toBe(true);
        expect(channel.emitted).toEqual([[ServerEvents.JOIN_ROOM, 'ABC123', 'Ana']]);
    });

    it('rejects a join when the channel reports an error', async () => {
        const channel = new FakeChannel();
        const sdk = new ControllerSDK({ channel });

        const joined = sdk.joinRoom('ZZZZZZ', 'Ana');
        channel.receive(ClientEvents.ERROR, { message: 'Room not found' });

        await expect(joined).rejects.toThrow('Room not found');
    });

    it('delivers a message from the console', () => {
        const channel = new FakeChannel();
        const sdk = new ControllerSDK({ channel });
        const callback = vi.fn();
        sdk.onMessage('hello', callback);

        channel.receive(ClientEvents.GAME_MESSAGE, { type: 'hello', data: 'hi', isPrivate: true });
        channel.receive(ClientEvents.GAME_MESSAGE, { type: 'other', data: 'no', isPrivate: false });

        expect(callback).toHaveBeenCalledOnce();
        expect(callback).toHaveBeenCalledWith('hi', { isPrivate: true });
    });

    it('throws when neither serverUrl nor channel is given', () => {
        expect(() => new ControllerSDK({} as never)).toThrow(
            'ControllerSDK needs either serverUrl or channel',
        );
    });

    it('passes on the PanicControlError a request is rejected with', async () => {
        const channel = new FakeChannel();
        channel.answer = () => Promise.reject(new PanicControlError('NOT_HOST', 'Host only'));
        const sdk = new ControllerSDK({ channel });

        const started = sdk.startGame();

        await expect(started).rejects.toBeInstanceOf(PanicControlError);
        await expect(started).rejects.toMatchObject({ code: 'NOT_HOST' });
        expect(channel.requests).toEqual([[ServerEvents.START_GAME, undefined]]);
    });

    it('closes the provided channel on disconnect', () => {
        const channel = new FakeChannel();

        new ControllerSDK({ channel }).disconnect();

        expect(channel.disconnect).toHaveBeenCalledOnce();
    });
});
