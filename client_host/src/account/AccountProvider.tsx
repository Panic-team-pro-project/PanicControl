import { useCallback, useEffect, useMemo, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import type { AuthResponse, MeResponse } from 'common/accounts';
import { serverUrl } from '../config';
import { AccountContext } from './accountContext';
import type { AccountContextValue, AccountStatus, AccountUser } from './account.types';
import { createAccountApi } from './logic/accountApi';
import { AccountApiError } from './logic/accountApiError';
import {
    clearAccountSession,
    loadAccountSession,
    saveAccountSession,
} from './logic/accountSession';

export default function AccountProvider({ children }: { children: ReactNode }): JSX.Element {
    const api = useMemo(() => createAccountApi(serverUrl), []);
    const [token, setToken] = useState<string | null>(null);
    const [user, setUser] = useState<AccountUser | null>(null);
    const [saved] = useState(() => loadAccountSession(localStorage, Date.now()));
    const [status, setStatus] = useState<AccountStatus>(saved === null ? 'guest' : 'loading');

    useEffect(() => {
        if (saved === null) {
            return undefined;
        }

        let cancelled = false;
        api.me(saved.token)
            .then((me) => {
                if (!cancelled) {
                    setToken(saved.token);
                    setUser(me.user);
                    setStatus('signedIn');
                }
            })
            .catch((error: unknown) => {
                if (error instanceof AccountApiError && error.status === 401) {
                    clearAccountSession(localStorage);
                }
                if (!cancelled) {
                    setStatus('guest');
                }
            });

        return () => {
            cancelled = true;
        };
    }, [api, saved]);

    const [sessionExpired, setSessionExpired] = useState(false);

    const forget = useCallback((reason?: 'expired'): void => {
        clearAccountSession(localStorage);
        setSessionExpired(reason === 'expired');
        setToken(null);
        setUser(null);
        setStatus('guest');
    }, []);

    const signIn = useCallback(
        (auth: AuthResponse): void => {
            saveAccountSession(localStorage, { token: auth.token, expiresAt: auth.expiresAt });
            setSessionExpired(false);
            setToken(auth.token);
            setUser({
                ...auth.user,
                createdAt: '',
                avatar: null,
                favoriteGames: [],
                history: [],
                achievements: [],
                stats: [],
            });
            setStatus('signedIn');
            // Complete profile (avatar, favourites) is fetched right after the sign-in.
            api.me(auth.token)
                .then((me) => setUser(me.user))
                .catch(() => undefined);
        },
        [api],
    );

    const signOut = useCallback(async (): Promise<void> => {
        if (token !== null) {
            await api.logout(token).catch(() => undefined);
        }
        forget();
    }, [api, token, forget]);

    const updateUser = useCallback((me: MeResponse): void => setUser(me.user), []);

    const clearSessionExpired = useCallback((): void => setSessionExpired(false), []);

    const value: AccountContextValue = {
        status,
        user,
        token,
        sessionExpired,
        clearSessionExpired,
        api,
        signIn,
        signOut,
        updateUser,
        forget,
    };

    return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}
