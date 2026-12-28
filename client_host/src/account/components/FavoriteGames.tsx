import type { JSX } from 'react';
import type { GameSummary } from 'common/gameManifest';

interface FavoriteGamesProps {
    games: GameSummary[] | null;
    error: string | null;
    favorites: string[];
    disabled: boolean;
    onToggle: (game: GameSummary, favorite: boolean) => void;
}

export default function FavoriteGames({
    games,
    error,
    favorites,
    disabled,
    onToggle,
}: FavoriteGamesProps): JSX.Element {
    if (error !== null) {
        return <p className="account-error">{error}</p>;
    }
    if (games === null) {
        return <p>Loading games…</p>;
    }

    const known = new Set(games.map((game) => game.id));
    const rows = [
        ...games,
        ...favorites.filter((id) => !known.has(id)).map((id) => ({ id, name: id })),
    ];
    if (rows.length === 0) {
        return <p>No games available yet.</p>;
    }

    return (
        <ul className="favorite-list">
            {rows.map((game) => {
                const favorite = favorites.includes(game.id);
                return (
                    <li key={game.id} className="favorite-row">
                        <span>
                            {game.name}
                            {!known.has(game.id) && ' (no longer available)'}
                        </span>
                        <button
                            type="button"
                            className="account-toggle"
                            aria-pressed={favorite}
                            disabled={disabled}
                            onClick={() => onToggle(game, !favorite)}
                        >
                            <span aria-hidden="true">{favorite ? '★' : '☆'}</span> Favourite
                            <span className="sr-only"> {game.name}</span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}
