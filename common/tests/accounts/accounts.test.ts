import { describe, expect, it } from 'vitest';
import { AccountErrorCodes, accountErrorMessages } from '../../accounts/accounts.js';

describe('account error codes', () => {
    it('has unique values', () => {
        const values = Object.values(AccountErrorCodes);

        expect(new Set(values).size).toBe(values.length);
    });

    it('has a non-empty message for every code', () => {
        for (const code of Object.values(AccountErrorCodes)) {
            expect(accountErrorMessages[code].trim().length).toBeGreaterThan(0);
        }
    });
});
