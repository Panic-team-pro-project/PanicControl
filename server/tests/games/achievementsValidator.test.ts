import { describe, expect, it } from 'vitest';
import { readAchievements } from '../../src/games/achievementsValidator.js';

const win = { id: 'first-win', name: 'First win', description: 'Win a match' };

describe('readAchievements', () => {
    it('keeps a valid list and trims the texts', () => {
        const other = { id: 'perfect', name: ' Perfect ', description: ' No life lost ' };

        expect(readAchievements([win, other])).toEqual({
            achievements: [win, { id: 'perfect', name: 'Perfect', description: 'No life lost' }],
            warnings: [],
        });
    });

    it('returns nothing and no warning when undefined', () => {
        expect(readAchievements(undefined)).toEqual({ achievements: undefined, warnings: [] });
    });

    it('ignores a value that is not a list, with one warning', () => {
        const result = readAchievements({ win });

        expect(result.achievements).toBeUndefined();
        expect(result.warnings).toHaveLength(1);
    });

    it.each([
        ['a bad id format', { ...win, id: 'First_Win' }],
        ['a too long id', { ...win, id: 'a'.repeat(65) }],
        ['a missing name', { ...win, name: undefined }],
        ['a blank name', { ...win, name: '   ' }],
        ['a too long name', { ...win, name: 'n'.repeat(61) }],
        ['a missing description', { ...win, description: undefined }],
        ['a too long description', { ...win, description: 'd'.repeat(201) }],
        ['a non-object entry', 'win'],
        ['a null entry', null],
    ])('drops an entry with %s and warns', (_label, bad) => {
        const other = { id: 'second', name: 'Second', description: 'Another one' };

        const result = readAchievements([win, bad, other]);

        expect(result.achievements).toEqual([win, other]);
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain('1');
    });

    it('drops a duplicated id and keeps the first', () => {
        const result = readAchievements([win, { ...win, name: 'Other name' }]);

        expect(result.achievements).toEqual([win]);
        expect(result.warnings).toHaveLength(1);
        expect(result.warnings[0]).toContain('first-win');
    });

    it('truncates beyond 50 achievements with one warning', () => {
        const many = Array.from({ length: 53 }, (_, i) => ({ ...win, id: `a-${i}` }));

        const result = readAchievements(many);

        expect(result.achievements).toHaveLength(50);
        expect(result.warnings).toHaveLength(1);
    });

    it('returns undefined when every entry is invalid', () => {
        const result = readAchievements([1, 2]);

        expect(result.achievements).toBeUndefined();
        expect(result.warnings).toHaveLength(2);
    });
});
