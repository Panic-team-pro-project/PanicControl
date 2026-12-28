import { describe, expect, it } from 'vitest';
import { safeReturnTo } from '../../../src/account/logic/returnTo';

describe('safeReturnTo', () => {
    it('keeps same-origin paths', () => {
        expect(safeReturnTo('/controller?roomCode=AB12')).toBe('/controller?roomCode=AB12');
        expect(safeReturnTo('/profile')).toBe('/profile');
    });

    it.each([
        ['//evil.com'],
        ['/\\evil.com'],
        ['https://evil.com'],
        ['javascript:alert(1)'],
        [''],
        ['\t/x'],
        ['/a\\b'],
        ['/a\nb'],
    ])('refuses %j', (value) => {
        expect(safeReturnTo(value)).toBeNull();
    });

    it('refuses null', () => {
        expect(safeReturnTo(null)).toBeNull();
    });
});
