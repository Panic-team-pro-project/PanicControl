import type { JoinIdentity, JoinIdentityInput } from '../controller.types';

export function joinIdentity(input: JoinIdentityInput): JoinIdentity {
    if (input.status === 'loading') {
        return { mode: 'pending', token: null, lockedName: null, avatar: null };
    }
    if (input.status === 'signedIn' && !input.playAsGuest && input.token && input.nickname) {
        return {
            mode: 'account',
            token: input.token,
            lockedName: input.nickname,
            avatar: input.avatar,
        };
    }

    return { mode: 'guest', token: null, lockedName: null, avatar: null };
}
