import { describe, expect, it } from 'vitest';
import { ApiErrorCodes, apiErrorMessages, avatarIds, isAvatarId } from '../../accounts/accounts.js';

describe('account error codes', () => {
    it('has unique values', () => {
        const values = Object.values(ApiErrorCodes);

        expect(new Set(values).size).toBe(values.length);
    });

    it('has a non-empty message for every code', () => {
        for (const code of Object.values(ApiErrorCodes)) {
            expect(apiErrorMessages[code].trim().length).toBeGreaterThan(0);
        }
    });
});

describe('avatar ids', () => {
    it('accepts only preset ids', () => {
        for (const id of avatarIds) {
            expect(isAvatarId(id)).toBe(true);
        }
        for (const value of ['avatar-99', '', null, 1]) {
            expect(isAvatarId(value)).toBe(false);
        }
    });
});
