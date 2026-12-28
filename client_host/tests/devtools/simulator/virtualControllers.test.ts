import { describe, expect, it } from 'vitest';
import { nextBotName, normalizeRoomCode } from '../../../src/devtools/simulator/virtualControllers';

describe('nextBotName', () => {
    it('starts at Bot 1', () => {
        expect(nextBotName([])).toBe('Bot 1');
    });

    it('takes the first free number', () => {
        expect(nextBotName(['Bot 1', 'Bot 2'])).toBe('Bot 3');
        expect(nextBotName(['Bot 1', 'Bot 3'])).toBe('Bot 2');
    });

    it('ignores names that are not bot names', () => {
        expect(nextBotName(['Mario', 'Bot 1'])).toBe('Bot 2');
    });
});

describe('normalizeRoomCode', () => {
    it('removes the spaces around and puts the code in capitals', () => {
        expect(normalizeRoomCode('  abc123 ')).toBe('ABC123');
    });

    it('stays empty when nothing was typed', () => {
        expect(normalizeRoomCode('   ')).toBe('');
    });
});
