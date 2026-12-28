import { describe, expect, it } from 'vitest';
import { tabIndexForKey } from '../../../src/devtools/overlay/tabNavigation';

describe('tabIndexForKey', () => {
    it('moves right and left, wrapping around', () => {
        expect(tabIndexForKey('ArrowRight', 0, 3)).toBe(1);
        expect(tabIndexForKey('ArrowRight', 2, 3)).toBe(0);
        expect(tabIndexForKey('ArrowLeft', 0, 3)).toBe(2);
    });

    it('jumps to the first and last tab', () => {
        expect(tabIndexForKey('Home', 2, 3)).toBe(0);
        expect(tabIndexForKey('End', 0, 3)).toBe(2);
    });

    it('ignores other keys', () => {
        expect(tabIndexForKey('Enter', 1, 3)).toBeNull();
    });
});
