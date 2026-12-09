import { describe, it, expect } from 'vitest';
import {
    BRIDGE_SOURCE,
    BRIDGE_VERSION,
    isGameAllowedEvent,
    parseBridgeMessage,
    parseBridgeSnapshot,
} from '../bridge.js';
import eventsCodes from '../eventsCodes.js';

const base = { source: BRIDGE_SOURCE, version: BRIDGE_VERSION, event: 'broadcast_message' };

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

    it('rejects invalid snapshots', () => {
        expect(parseBridgeSnapshot(null)).toBeNull();
        expect(parseBridgeSnapshot({ players: [] })).toBeNull();
        expect(parseBridgeSnapshot({ game, players: {} })).toBeNull();
        expect(parseBridgeSnapshot({ game, players: [{ ...player, isHost: 'yes' }] })).toBeNull();
    });
});

describe('isGameAllowedEvent', () => {
    it('allows game events', () => {
        for (const e of ['broadcast_message', 'set_player_role', 'ping_player', 'bridge:ready']) {
            expect(isGameAllowedEvent(e)).toBe(true);
        }
    });

    it('allows the controller layout event', () => {
        expect(isGameAllowedEvent(eventsCodes.ServerEvents.SET_CONTROLLER_LAYOUT)).toBe(true);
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
