import type { CatalogueCommandEvent, CatalogueFocus } from 'sdk';
import type { CardPanel, OpenCardPanel } from '../console.types';

export interface CatalogueCommandResult {
    panel: OpenCardPanel | null;
    toggleFavorite: boolean;
}

const panelByFocus: Partial<Record<CatalogueFocus, CardPanel>> = {
    achievements: 'achievements',
    leaderboard: 'leaderboard',
};

// What a host command does on the console: open or close a card panel, or toggle a favourite.
export function applyCatalogueCommand(
    event: CatalogueCommandEvent,
    current: OpenCardPanel | null,
): CatalogueCommandResult {
    if (event.command === 'back') {
        return { panel: null, toggleFavorite: false };
    }
    if (event.focus === 'favorite') {
        return { panel: current, toggleFavorite: true };
    }

    const panel = panelByFocus[event.focus];
    if (panel === undefined) {
        return { panel: current, toggleFavorite: false };
    }
    const alreadyOpen = current?.gameId === event.gameId && current.panel === panel;

    return { panel: alreadyOpen ? null : { gameId: event.gameId, panel }, toggleFavorite: false };
}

export function panelOf(open: OpenCardPanel | null, gameId: string): CardPanel | null {
    return open?.gameId === gameId ? open.panel : null;
}

const focusLabels: Record<CatalogueFocus, string> = {
    game: 'Jeu',
    achievements: 'Succès',
    favorite: 'Favori',
    leaderboard: 'Classement',
};

// Screen reader text when the host moves inside a card (nothing for the game itself).
export function focusAnnouncement(focus: CatalogueFocus, gameName: string): string | null {
    return focus === 'game' ? null : `${focusLabels[focus]} — ${gameName}`;
}
