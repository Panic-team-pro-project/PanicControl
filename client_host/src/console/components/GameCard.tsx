import type { JSX } from 'react';
import type { CatalogueFocus, GameManifest } from 'sdk';
import { useAccount } from '../../account/hooks/useAccount';
import GameCardActions from './GameCardActions';
import { featureLabels, playersLabel } from '../logic/catalogueLabels';
import type { CardPanel, GameCardFavorite } from '../console.types';

function cardClass(isSelected: boolean, focused: boolean): string {
    const selected = isSelected ? ' console-game-card-selected' : '';

    return `console-game-card${selected}${focused ? ' remote-focus-card' : ''}`;
}

export default function GameCard({
    game,
    isSelected,
    favorite,
    remoteFocus,
    panel,
    onPanelChange,
}: {
    game: GameManifest;
    isSelected: boolean;
    favorite?: GameCardFavorite;
    remoteFocus: CatalogueFocus;
    panel: CardPanel | null;
    onPanelChange: (panel: CardPanel | null) => void;
}): JSX.Element {
    const { status } = useAccount();

    return (
        <li
            className={cardClass(isSelected, isSelected && remoteFocus === 'game')}
            aria-current={isSelected ? 'true' : undefined}
        >
            <div className="game-details">
                {isSelected && <span className="selected-badge">✔ Sélectionné</span>}
                <h3>{game.name}</h3>
                <p>
                    {playersLabel(game)} · ≈ {game.durationMinutes} min
                </p>
                {game.description && <p>{game.description}</p>}
                {game.accessibilityFeatures.length === 0 ? (
                    <p>Aucune option d'accessibilité déclarée</p>
                ) : (
                    <ul className="feature-list">
                        {game.accessibilityFeatures.map((feature) => (
                            <li key={feature}>{featureLabels[feature]}</li>
                        ))}
                    </ul>
                )}
                <GameCardActions
                    game={game}
                    remoteFocus={isSelected ? remoteFocus : null}
                    panel={panel}
                    onPanelChange={onPanelChange}
                    favorite={favorite}
                    signedIn={status === 'signedIn'}
                />
            </div>
        </li>
    );
}
