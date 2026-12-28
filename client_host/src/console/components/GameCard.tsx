import type { JSX } from 'react';
import type { GameManifest } from 'sdk';
import { featureLabels, playersLabel } from '../logic/catalogueLabels';

export default function GameCard({
    game,
    isSelected,
}: {
    game: GameManifest;
    isSelected: boolean;
}): JSX.Element {
    return (
        <li
            className={
                isSelected ? 'console-game-card console-game-card-selected' : 'console-game-card'
            }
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
                {game.achievements !== undefined && game.achievements.length > 0 && (
                    <details className="achievement-list">
                        <summary>Succès ({game.achievements.length})</summary>
                        <ul>
                            {game.achievements.map((achievement) => (
                                <li key={achievement.id}>
                                    <strong>{achievement.name}</strong> — {achievement.description}
                                </li>
                            ))}
                        </ul>
                    </details>
                )}
            </div>
        </li>
    );
}
