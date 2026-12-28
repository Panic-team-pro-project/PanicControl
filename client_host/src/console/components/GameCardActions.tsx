import type { JSX } from 'react';
import type { CatalogueFocus, GameManifest } from 'sdk';
import { favoriteToggleLabel } from '../../account/logic/favorites';
import LeaderboardDialog from './LeaderboardDialog';
import type { CardPanel, GameCardFavorite } from '../console.types';

interface GameCardActionsProps {
    game: GameManifest;
    remoteFocus: CatalogueFocus | null;
    panel: CardPanel | null;
    onPanelChange: (panel: CardPanel | null) => void;
    favorite: GameCardFavorite | undefined;
    signedIn: boolean;
}

function focusClass(base: string, focused: boolean): string {
    return focused ? `${base} remote-focus` : base;
}

export default function GameCardActions({
    game,
    remoteFocus,
    panel,
    onPanelChange,
    favorite,
    signedIn,
}: GameCardActionsProps): JSX.Element {
    const achievements = game.achievements ?? [];

    return (
        <>
            {achievements.length > 0 && (
                <details
                    className={focusClass('achievement-list', remoteFocus === 'achievements')}
                    open={panel === 'achievements'}
                    onToggle={(event) => {
                        const open = event.currentTarget.open;
                        if (open !== (panel === 'achievements')) {
                            onPanelChange(open ? 'achievements' : null);
                        }
                    }}
                >
                    <summary>Succès ({achievements.length})</summary>
                    <ul>
                        {achievements.map((achievement) => (
                            <li key={achievement.id}>
                                <strong>{achievement.name}</strong> — {achievement.description}
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {favorite !== undefined && (
                <button
                    type="button"
                    className={focusClass('game-card-favorite', remoteFocus === 'favorite')}
                    aria-pressed={favorite.active}
                    aria-label={favoriteToggleLabel(game.name, favorite.active)}
                    disabled={favorite.pending}
                    onClick={favorite.onToggle}
                >
                    <span aria-hidden="true">{favorite.active ? '★' : '☆'}</span>
                    {favorite.active ? 'Favori' : 'Ajouter aux favoris'}
                </button>
            )}
            {signedIn && (
                <>
                    <button
                        type="button"
                        className={focusClass('game-card-link', remoteFocus === 'leaderboard')}
                        aria-haspopup="dialog"
                        aria-label={`Voir le classement de ${game.name}`}
                        onClick={() => onPanelChange('leaderboard')}
                    >
                        Voir le classement
                    </button>
                    <LeaderboardDialog
                        game={game}
                        open={panel === 'leaderboard'}
                        onClose={() => onPanelChange(null)}
                    />
                </>
            )}
        </>
    );
}
