import type { JSX } from 'react';
import type { GameSummary } from 'common/gameManifest';
import { listFavoriteGames } from '../logic/favorites';

interface FavoriteGamesProps {
    games: GameSummary[] | null;
    favorites: string[];
}

export default function FavoriteGames({ games, favorites }: FavoriteGamesProps): JSX.Element {
    const items = listFavoriteGames(games, favorites);
    if (items.length === 0) {
        return <p>No favourite games yet. Add some from the game catalogue.</p>;
    }

    return (
        <ul className="favorite-list">
            {items.map((item) => (
                <li key={item.id} className="favorite-row">
                    <span>
                        <span aria-hidden="true">★ </span>
                        {item.name}
                        {!item.available && ' (no longer available)'}
                    </span>
                </li>
            ))}
        </ul>
    );
}
