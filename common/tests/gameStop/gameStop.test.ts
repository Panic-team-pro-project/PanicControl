import { describe, it, expect } from 'vitest';
import { gameStopReasons, isGameStopReason } from '../../gameStop/gameStop.js';

describe('isGameStopReason', () => {
    it('accepts the known reasons', () => {
        expect([...gameStopReasons]).toEqual(['stopped', 'crashed', 'timeout']);
        for (const reason of gameStopReasons) expect(isGameStopReason(reason)).toBe(true);
    });

    it('refuses anything else', () => {
        for (const value of ['boom', 42, undefined, null, 'STOPPED', {}, ['stopped']]) {
            expect(isGameStopReason(value)).toBe(false);
        }
    });
});
