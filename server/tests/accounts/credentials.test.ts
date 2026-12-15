import { AccountErrorCodes } from 'common/accounts';
import { describe, expect, it } from 'vitest';
import { parseLogin, parseRegistration } from '../../src/accounts/credentials.js';

const password = 'abcdefg1';

function codeOf(result: ReturnType<typeof parseRegistration>): string | undefined {
    return result.ok ? undefined : result.code;
}

describe('parseRegistration', () => {
    it('returns the trimmed nickname and ignores extra fields', () => {
        const result = parseRegistration({ nickname: '  Luigi  ', password, email: 'a@b.c' });

        expect(result).toEqual({ ok: true, credentials: { nickname: 'Luigi', password } });
    });

    it('rejects a body that is not a plain object', () => {
        for (const body of [null, undefined, [], 'text', 42]) {
            expect(codeOf(parseRegistration(body))).toBe(AccountErrorCodes.invalidPayload);
        }
    });

    it('rejects an invalid nickname', () => {
        const nicknames = [undefined, 42, '', '   ', 'a'.repeat(21), 'HiTLeR'];

        for (const nickname of nicknames) {
            expect(codeOf(parseRegistration({ nickname, password }))).toBe(
                AccountErrorCodes.invalidNickname,
            );
        }
    });

    it('rejects an invalid password', () => {
        const passwords = [undefined, 42, 'abcdef1', 'abcdefgh', '12345678', 'é'.repeat(37) + '1'];

        for (const value of passwords) {
            expect(codeOf(parseRegistration({ nickname: 'Luigi', password: value }))).toBe(
                AccountErrorCodes.invalidPassword,
            );
        }
    });

    it('accepts a password of exactly 72 bytes', () => {
        const value = `${'a'.repeat(71)}1`;

        expect(parseRegistration({ nickname: 'Luigi', password: value }).ok).toBe(true);
    });
});

describe('parseLogin', () => {
    it('accepts non-empty strings without composition rules', () => {
        expect(parseLogin({ nickname: ' Luigi ', password: 'x' })).toEqual({
            ok: true,
            credentials: { nickname: 'Luigi', password: 'x' },
        });
    });

    it('rejects missing or invalid fields as an invalid payload', () => {
        const bodies = [
            null,
            [],
            {},
            { nickname: 'Luigi' },
            { password },
            { nickname: '', password },
            { nickname: 'Luigi', password: '' },
            { nickname: 1, password },
        ];

        for (const body of bodies) {
            expect(codeOf(parseLogin(body))).toBe(AccountErrorCodes.invalidPayload);
        }
    });
});
