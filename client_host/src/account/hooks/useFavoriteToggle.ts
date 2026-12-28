import { useCallback, useMemo, useState } from 'react';
import { AccountApiError } from '../logic/accountApiError';
import { favoriteToggleMessage } from '../logic/favorites';
import { useAccount } from './useAccount';

export interface FavoriteToggleState {
    enabled: boolean;
    pendingId: string | null;
    message: string;
    error: string | null;
    isFavorite: (gameId: string) => boolean;
    toggle: (game: { id: string; name: string }) => Promise<void>;
}

export function useFavoriteToggle(): FavoriteToggleState {
    const { api, status, token, user, forget, updateUser } = useAccount();
    const [pendingId, setPendingId] = useState<string | null>(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState<string | null>(null);
    const favorites = useMemo(() => user?.favoriteGames ?? [], [user]);

    const isFavorite = useCallback((gameId: string) => favorites.includes(gameId), [favorites]);

    const toggle = useCallback(
        async (game: { id: string; name: string }): Promise<void> => {
            if (token === null || pendingId !== null) {
                return;
            }

            const favorite = !favorites.includes(game.id);
            setPendingId(game.id);
            setError(null);
            setMessage('');
            try {
                updateUser(
                    favorite
                        ? await api.addFavorite(token, game.id)
                        : await api.removeFavorite(token, game.id),
                );
                setMessage(favoriteToggleMessage(game.name, favorite));
            } catch (e: unknown) {
                if (e instanceof AccountApiError && e.status === 401) {
                    forget('expired');
                    return;
                }
                setError('Impossible de modifier les favoris. Réessayez.');
            } finally {
                setPendingId(null);
            }
        },
        [api, token, pendingId, favorites, forget, updateUser],
    );

    return {
        enabled: status === 'signedIn' && user !== null,
        pendingId,
        message,
        error,
        isFavorite,
        toggle,
    };
}
