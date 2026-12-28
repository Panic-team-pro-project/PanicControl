import { describe, it, expect } from 'vitest';
import {
    bridgeErrorMessageMax,
    bridgeErrorStackMax,
    bridgeSource,
    bridgeVersion,
} from '../../bridge/bridge.js';
import {
    parseBridgeError,
    parseBridgeMessage,
    parseBridgeSnapshot,
} from '../../bridge/bridgeParsers.js';

const base = { source: bridgeSource, version: bridgeVersion, event: 'broadcast_message' };

describe('parseBridgeMessage', () => {
    it('accepts emit with and without payload', () => {
        expect(parseBridgeMessage({ ...base, kind: 'emit' })).toEqual({ ...base, kind: 'emit' });
        const withPayload = { ...base, kind: 'emit', payload: { a: 1 } };
        expect(parseBridgeMessage(withPayload)).toEqual(withPayload);
    });

    it('accepts event, request and success response', () => {
        expect(parseBridgeMessage({ ...base, kind: 'event' })).toEqual({ ...base, kind: 'event' });
        const req = { ...base, kind: 'request', id: 'r1' };
        expect(parseBridgeMessage(req)).toEqual(req);
        const res = { ...base, kind: 'response', id: 'r1', payload: 3 };
        expect(parseBridgeMessage(res)).toEqual(res);
    });

    it('accepts responses with a server or bridge error', () => {
        for (const code of ['NOT_CONSOLE', 'NOT_ALLOWED']) {
            const res = { ...base, kind: 'response', id: 'r1', error: { code, message: 'no' } };
            expect(parseBridgeMessage(res)).toEqual(res);
        }
    });

    it('drops unknown keys and omits absent payload', () => {
        const parsed = parseBridgeMessage({ ...base, kind: 'emit', extra: 1 });
        expect(parsed).toEqual({ ...base, kind: 'emit' });
        expect(parsed).not.toHaveProperty('payload');
        expect(parsed).not.toHaveProperty('extra');
    });

    it('rejects non-objects', () => {
        for (const v of [undefined, null, 'x', 42, [], [base]]) {
            expect(parseBridgeMessage(v)).toBeNull();
        }
    });

    it('rejects wrong source, version or kind', () => {
        const ok = { ...base, kind: 'emit' };
        expect(parseBridgeMessage({ ...ok, source: 'other' })).toBeNull();
        expect(parseBridgeMessage({ ...ok, version: 2 })).toBeNull();
        expect(parseBridgeMessage({ ...ok, version: '1' })).toBeNull();
        expect(parseBridgeMessage({ ...ok, kind: 'nope' })).toBeNull();
    });

    it('rejects a bad event', () => {
        expect(parseBridgeMessage({ ...base, kind: 'emit', event: '' })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'emit', event: 5 })).toBeNull();
    });

    it('rejects bad ids', () => {
        expect(parseBridgeMessage({ ...base, kind: 'request' })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'request', id: '' })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'request', id: 1 })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'response' })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'emit', id: 'x' })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'event', id: 'x' })).toBeNull();
    });

    it('rejects errors on non-responses and invalid errors', () => {
        const error = { code: 'NOT_HOST', message: 'm' };
        expect(parseBridgeMessage({ ...base, kind: 'request', id: 'a', error })).toBeNull();
        expect(parseBridgeMessage({ ...base, kind: 'emit', error })).toBeNull();
        const res = { ...base, kind: 'response', id: 'a' };
        expect(parseBridgeMessage({ ...res, error: { code: 'WHAT', message: 'm' } })).toBeNull();
        expect(parseBridgeMessage({ ...res, error: { code: 'NOT_HOST', message: 1 } })).toBeNull();
        expect(parseBridgeMessage({ ...res, error: 'boom' })).toBeNull();
    });
});

const game = { id: 'g', name: 'Game' };
const player = {
    name: 'Ann',
    playerId: 'p1',
    isConnected: true,
    isHost: false,
    role: null,
    status: 'alive',
    avatar: null,
};

describe('parseBridgeSnapshot', () => {
    it('accepts a snapshot', () => {
        const parsed = parseBridgeSnapshot({ game, players: [player] });
        expect(parsed?.players).toEqual([player]);
        expect(parsed).not.toHaveProperty('self');
    });

    it('drops an extra self key', () => {
        const self = { playerId: 'p1', role: 'wolf', status: null };
        const parsed = parseBridgeSnapshot({ game, players: [player], self });
        expect(parsed?.players).toEqual([player]);
        expect(parsed).not.toHaveProperty('self');
    });

    it('keeps a preset avatar and turns an unknown one into null', () => {
        const parsed = parseBridgeSnapshot({
            game,
            players: [
                { ...player, avatar: 'avatar-01' },
                { ...player, avatar: 'evil.png' },
                { ...player, avatar: undefined },
            ],
        });
        expect(parsed?.players.map((p) => p.avatar)).toEqual(['avatar-01', null, null]);
    });

    it('rejects invalid snapshots', () => {
        expect(parseBridgeSnapshot(null)).toBeNull();
        expect(parseBridgeSnapshot({ players: [] })).toBeNull();
        expect(parseBridgeSnapshot({ game, players: {} })).toBeNull();
        expect(parseBridgeSnapshot({ game, players: [{ ...player, isHost: 'yes' }] })).toBeNull();
    });
});

describe('parseBridgeError', () => {
    it('accepts a message alone, without a stack key', () => {
        const parsed = parseBridgeError({ message: 'boom' });
        expect(parsed).toEqual({ message: 'boom' });
        expect(parsed).not.toHaveProperty('stack');
    });

    it('accepts a message with a stack', () => {
        expect(parseBridgeError({ message: 'boom', stack: 'at a:1' })).toEqual({
            message: 'boom',
            stack: 'at a:1',
        });
    });

    it('truncates long messages and stacks', () => {
        const parsed = parseBridgeError({
            message: 'm'.repeat(bridgeErrorMessageMax + 10),
            stack: 's'.repeat(bridgeErrorStackMax + 10),
        });
        expect(parsed?.message).toHaveLength(bridgeErrorMessageMax);
        expect(parsed?.stack).toHaveLength(bridgeErrorStackMax);
    });

    it('rejects invalid payloads', () => {
        for (const payload of [
            null,
            'boom',
            42,
            [],
            {},
            { message: '' },
            { message: 42 },
            { message: 'boom', stack: 42 },
            { message: 'boom', stack: null },
        ]) {
            expect(parseBridgeError(payload)).toBeNull();
        }
    });
});
