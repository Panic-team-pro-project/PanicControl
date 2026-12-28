import { avatarIds } from 'common/accounts';
import { describe, expect, it } from 'vitest';
import { avatarImageUrl, avatarOptions } from '../../../src/account/logic/avatars';

describe('avatars', () => {
    it('has one option per avatar id, in order', () => {
        expect(avatarOptions.map((option) => option.id)).toEqual([...avatarIds]);
    });

    it('has non-empty unique labels', () => {
        const labels = avatarOptions.map((option) => option.label);
        expect(labels.every((label) => label.trim() !== '')).toBe(true);
        expect(new Set(labels).size).toBe(labels.length);
    });

    it('points to the public svg files', () => {
        for (const option of avatarOptions) {
            expect(option.url).toBe(`/avatars/${option.id}.svg`);
            expect(avatarImageUrl(option.id)).toBe(option.url);
        }
    });
});
