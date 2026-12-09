import type { JSX, RefObject } from 'react';
import type { GameManifest } from 'sdk';
import GameCard from './GameCard';

interface GameLibraryProps {
    titleRef: RefObject<HTMLHeadingElement | null>;
    catalogueTitleRef: RefObject<HTMLHeadingElement | null>;
    games: GameManifest[];
    selectedGameId: string | null;
    connectedCount: number;
    stopNotice: string | null;
}

export default function GameLibrary({
    titleRef,
    catalogueTitleRef,
    games,
    selectedGameId,
    connectedCount,
    stopNotice,
}: GameLibraryProps): JSX.Element {
    const plural = connectedCount > 1;

    return (
        <section className="game-library" aria-labelledby="library-title">
            <div className="library-heading">
                <div>
                    <div className="hero-tag">
                        <span /> SESSION MULTIJOUEUR
                    </div>
                    <h1 id="library-title" ref={titleRef} tabIndex={-1}>
                        Choisissez votre <span>jeu.</span>
                    </h1>
                    <p>L'hôte choisit le jeu avec la croix de sa manette, puis appuie sur OK.</p>
                </div>

                <div className="library-player-count">
                    <strong>{connectedCount}</strong>
                    {plural ? 'JOUEURS PRÊTS' : 'JOUEUR PRÊT'}
                </div>
            </div>

            <h2 id="catalogue-title" tabIndex={-1} ref={catalogueTitleRef}>
                Catalogue des jeux
            </h2>

            {stopNotice && <p className="console-error">{stopNotice}</p>}

            {games.length === 0 ? (
                <p className="catalogue-empty">Aucun jeu disponible pour l'instant</p>
            ) : (
                <ul className="game-grid">
                    {games.map((game) => (
                        <GameCard
                            key={game.id}
                            game={game}
                            isSelected={game.id === selectedGameId}
                        />
                    ))}
                </ul>
            )}

            <div className="library-footer">
                <span>PANICCONTROL</span>
                <span>
                    {connectedCount} {plural ? 'JOUEURS EN LIGNE' : 'JOUEUR EN LIGNE'}
                </span>
            </div>
        </section>
    );
}
