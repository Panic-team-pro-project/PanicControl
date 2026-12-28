import { useEffect, useState } from 'react';
import { useLatest } from '../../shared/hooks/useLatest';
import type { CatalogueCommandEvent, GameManifest } from 'sdk';
import type { OpenCardPanel } from '../console.types';
import { applyCatalogueCommand } from '../logic/catalogueRemote';

interface CardPanelsOptions {
    games: GameManifest[];
    selectedGameId: string | null;
    onCatalogueCommand: (callback: (event: CatalogueCommandEvent) => void) => () => void;
    toggleFavorite: (game: GameManifest) => void;
}

// Panels open on the catalogue cards, driven by the mouse, the keyboard or the host's controller.
export function useCardPanels({
    games,
    selectedGameId,
    onCatalogueCommand,
    toggleFavorite,
}: CardPanelsOptions): [OpenCardPanel | null, (panel: OpenCardPanel | null) => void] {
    const [panel, setPanel] = useState<OpenCardPanel | null>(null);
    const panelRef = useLatest(panel);

    const [panelSelection, setPanelSelection] = useState(selectedGameId);
    if (panelSelection !== selectedGameId) {
        // A new game is highlighted: what was open on the previous one closes.
        setPanelSelection(selectedGameId);
        setPanel(null);
    }

    useEffect(
        () =>
            onCatalogueCommand((event) => {
                const result = applyCatalogueCommand(event, panelRef.current);
                const game = games.find((candidate) => candidate.id === event.gameId);
                if (result.toggleFavorite && game) {
                    toggleFavorite(game);
                }
                setPanel(result.panel);
            }),
        [onCatalogueCommand, games, toggleFavorite, panelRef],
    );

    return [panel, setPanel];
}
