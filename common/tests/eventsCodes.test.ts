import { describe, it, expect } from 'vitest';
import { GAME_STOP_REASONS, isGameStopReason } from '../eventsCodes.js';

describe('isGameStopReason', () => {
    it('accepts the known reasons', () => {
        expect([...GAME_STOP_REASONS]).toEqual(['stopped', 'crashed', 'timeout']);
        for (const reason of GAME_STOP_REASONS) expect(isGameStopReason(reason)).toBe(true);
    });

    it('refuses anything else', () => {
        for (const value of ['boom', 42, undefined, null, 'STOPPED', {}, ['stopped']]) {
            expect(isGameStopReason(value)).toBe(false);
        }
    });
});
