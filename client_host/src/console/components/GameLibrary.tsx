import type { JSX, RefObject } from 'react';
import type { CatalogueCommandEvent, CatalogueFocus, GameManifest } from 'sdk';
import { useFavoriteToggle } from '../../account/hooks/useFavoriteToggle';
import { useCardPanels } from '../hooks/useCardPanels';
import { panelOf } from '../logic/catalogueRemote';
import GameCard from './GameCard';

interface GameLibraryProps {
    titleRef: RefObject<HTMLHeadingElement | null>;
    catalogueTitleRef: RefObject<HTMLHeadingElement | null>;
    games: GameManifest[];
    selectedGameId: string | null;
    catalogueFocus: CatalogueFocus;
    onCatalogueCommand: (callback: (event: CatalogueCommandEvent) => void) => () => void;
    connectedCount: number;
    stopNotice: string | null;
}

export default function GameLibrary({
    titleRef,
    catalogueTitleRef,
    games,
    selectedGameId,
    catalogueFocus,
    onCatalogueCommand,
    connectedCount,
    stopNotice,
}: GameLibraryProps): JSX.Element {
    const plural = connectedCount > 1;
    const favorites = useFavoriteToggle();
    const [panel, setPanel] = useCardPanels({
        games,
        selectedGameId,
        onCatalogueCommand,
        toggleFavorite: (game) => void favorites.toggle(game),
    });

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
                            remoteFocus={catalogueFocus}
                            panel={panelOf(panel, game.id)}
                            onPanelChange={(next) =>
                                setPanel(next === null ? null : { gameId: game.id, panel: next })
                            }
                            {...(favorites.enabled && {
                                favorite: {
                                    active: favorites.isFavorite(game.id),
                                    pending: favorites.pendingId === game.id,
                                    onToggle: () => void favorites.toggle(game),
                                },
                            })}
                        />
                    ))}
                </ul>
            )}

            <div aria-live="polite" className="sr-only">
                {favorites.message}
            </div>
            <div role="alert">
                {favorites.error !== null && <p className="console-error">{favorites.error}</p>}
            </div>

            <div className="library-footer">
                <span>PANICCONTROL</span>
                <span>
                    {connectedCount} {plural ? 'JOUEURS EN LIGNE' : 'JOUEUR EN LIGNE'}
                </span>
            </div>
        </section>
    );
}
