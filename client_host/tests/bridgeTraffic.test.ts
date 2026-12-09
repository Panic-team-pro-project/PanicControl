import { describe, expect, it } from 'vitest';
import type { TrafficEntry } from 'sdk';
import {
    BRIDGE_IGNORED_EVENTS,
    BRIDGE_TRAFFIC_PER_KEY,
    BRIDGE_TRAFFIC_TOTAL,
    createBridgeTrafficLimiter,
    trafficKey,
} from '../src/lib/bridgeTraffic';

function entry(patch: Partial<TrafficEntry> = {}): TrafficEntry {
    return { direction: 'in', event: 'broadcast_message', data: {}, time: 0, ...patch };
}

function action(playerId: string, type: string, time = 0): TrafficEntry {
    return entry({
        direction: 'out',
        event: 'player_action',
        data: { kind: 'event', payload: { playerId, type } },
        time,
    });
}

describe('trafficKey', () => {
    it('separates player actions by player and type', () => {
        expect(trafficKey(action('p1', 'jump'))).toBe('out|player_action|p1|jump');
    });

    it('uses direction and event for other events', () => {
        expect(trafficKey(entry())).toBe('in|broadcast_message');
    });

    it('falls back to direction and event on an unexpected player_action shape', () => {
        expect(trafficKey(entry({ event: 'player_action', data: 'x' }))).toBe('in|player_action');
        expect(
            trafficKey(entry({ event: 'player_action', data: { payload: { playerId: 1 } } })),
        ).toBe('in|player_action');
        expect(trafficKey(entry({ event: 'player_action', data: null }))).toBe('in|player_action');
    });
});

describe('bridge traffic limiter', () => {
    it('accepts up to the per-key quota, refuses the next, then accepts after the window', () => {
        const limiter = createBridgeTrafficLimiter();
        for (let i = 0; i < BRIDGE_TRAFFIC_PER_KEY; i++) {
            expect(limiter.accept(action('p1', 'jump', i))).toBe(true);
        }
        expect(limiter.accept(action('p1', 'jump', 500))).toBe(false);
        expect(limiter.accept(action('p1', 'jump', 1000))).toBe(true);
    });

    it('keeps separate quotas per player and per action type', () => {
        const limiter = createBridgeTrafficLimiter();
        for (let i = 0; i < BRIDGE_TRAFFIC_PER_KEY; i++) limiter.accept(action('p1', 'jump'));
        expect(limiter.accept(action('p1', 'jump'))).toBe(false);
        expect(limiter.accept(action('p2', 'jump'))).toBe(true);
        expect(limiter.accept(action('p1', 'move'))).toBe(true);
    });

    it('caps the total per window across keys', () => {
        const limiter = createBridgeTrafficLimiter();
        for (let i = 0; i < BRIDGE_TRAFFIC_TOTAL; i++) {
            expect(limiter.accept(entry({ event: `custom_${i}`, time: 10 }))).toBe(true);
        }
        expect(limiter.accept(entry({ event: 'another', time: 10 }))).toBe(false);
        expect(limiter.accept(entry({ event: 'another', time: 1010 }))).toBe(true);
    });

    it.each([...BRIDGE_IGNORED_EVENTS])('refuses the ignored event %s', (event) => {
        expect(createBridgeTrafficLimiter().accept(entry({ event }))).toBe(false);
    });

    it('ignores exactly the ping and pong events', () => {
        expect([...BRIDGE_IGNORED_EVENTS].sort()).toEqual(
            ['bridge:ping', 'bridge:pong', 'latency_pong', 'ping_player', 'ping_server'].sort(),
        );
    });
});
