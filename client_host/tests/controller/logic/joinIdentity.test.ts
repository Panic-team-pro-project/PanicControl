import { describe, expect, it } from 'vitest';
import { joinIdentity } from '../../../src/controller/logic/joinIdentity';
import type { JoinIdentityInput } from '../../../src/controller/controller.types';

const signedIn: JoinIdentityInput = {
    status: 'signedIn',
    nickname: 'Ada',
    avatar: 'avatar-01',
    token: 'jwt',
    playAsGuest: false,
};

describe('joinIdentity', () => {
    it('is pending while the account loads', () => {
        const result = joinIdentity({ ...signedIn, status: 'loading' });
        expect(result).toEqual({ mode: 'pending', token: null, lockedName: null, avatar: null });
    });

    it('is a guest when signed out', () => {
        const result = joinIdentity({
            status: 'guest',
            nickname: null,
            avatar: null,
            token: null,
            playAsGuest: false,
        });
        expect(result).toEqual({ mode: 'guest', token: null, lockedName: null, avatar: null });
    });

    it('uses the account when signed in', () => {
        expect(joinIdentity(signedIn)).toEqual({
            mode: 'account',
            token: 'jwt',
            lockedName: 'Ada',
            avatar: signedIn.avatar,
        });
    });

    it('is a guest without token when the player chose to play as guest', () => {
        const result = joinIdentity({ ...signedIn, playAsGuest: true });
        expect(result).toEqual({ mode: 'guest', token: null, lockedName: null, avatar: null });
    });

    it('is a guest when signed in without a token', () => {
        expect(joinIdentity({ ...signedIn, token: null }).mode).toBe('guest');
    });
});
