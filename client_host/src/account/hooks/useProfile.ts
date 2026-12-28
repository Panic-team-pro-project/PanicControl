import { useCallback, useEffect, useState } from 'react';
import type { AvatarId } from 'common/accounts';
import type { GameSummary } from 'common/gameManifest';
import { AccountApiError } from '../logic/accountApiError';
import { useAccount } from './useAccount';

export interface ProfileState {
    games: GameSummary[] | null;
    gamesError: string | null;
    pending: boolean;
    message: string;
    error: string | null;
    selectAvatar: (avatar: AvatarId) => Promise<void>;
    toggleFavorite: (game: { id: string; name: string }, favorite: boolean) => Promise<void>;
}

function useRefreshProfile(): void {
    const { api, token, updateUser } = useAccount();

    useEffect(() => {
        if (token === null) {
            return undefined;
        }

        let cancelled = false;
        api.me(token)
            .then((me) => {
                if (!cancelled) {
                    updateUser(me);
                }
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, [api, token, updateUser]);
}

export function useProfile(): ProfileState {
    const { api, token, forget, updateUser } = useAccount();
    const [games, setGames] = useState<GameSummary[] | null>(null);
    const [gamesError, setGamesError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);

    useRefreshProfile();

    useEffect(() => {
        let cancelled = false;
        api.listGames()
            .then((list) => {
                if (!cancelled) {
                    setGames(list);
                }
            })
            .catch((e: unknown) => {
                if (!cancelled) {
                    setGamesError(e instanceof Error ? e.message : 'Cannot load the games.');
                }
            });

        return () => {
            cancelled = true;
        };
    }, [api]);

    const run = useCallback(
        async (action: (t: string) => Promise<void>, success: string): Promise<void> => {
            if (token === null) {
                return;
            }

            setPending(true);
            setError(null);
            setMessage('');
            try {
                await action(token);
                setMessage(success);
            } catch (e: unknown) {
                if (e instanceof AccountApiError && e.status === 401) {
                    forget('expired');
                    return;
                }
                setError(e instanceof Error ? e.message : 'Something went wrong.');
            } finally {
                setPending(false);
            }
        },
        [token, forget],
    );

    const selectAvatar = useCallback(
        (avatar: AvatarId): Promise<void> =>
            run(async (t) => updateUser(await api.setAvatar(t, avatar)), 'Avatar saved'),
        [run, api, updateUser],
    );

    const toggleFavorite = useCallback(
        (game: { id: string; name: string }, favorite: boolean): Promise<void> =>
            run(
                async (t) =>
                    updateUser(
                        favorite
                            ? await api.addFavorite(t, game.id)
                            : await api.removeFavorite(t, game.id),
                    ),
                favorite
                    ? `${game.name} added to favourites`
                    : `${game.name} removed from favourites`,
            ),
        [run, api, updateUser],
    );

    return { games, gamesError, pending, message, error, selectAvatar, toggleFavorite };
}
