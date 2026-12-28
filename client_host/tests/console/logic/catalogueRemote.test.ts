import { describe, expect, it } from 'vitest';
import {
    applyCatalogueCommand,
    focusAnnouncement,
    panelOf,
} from '../../../src/console/logic/catalogueRemote';

describe('applyCatalogueCommand', () => {
    it('opens the achievements of the game, then closes them on a second OK', () => {
        const event = { command: 'activate', gameId: 'quiz', focus: 'achievements' } as const;

        const opened = applyCatalogueCommand(event, null);
        expect(opened).toEqual({
            panel: { gameId: 'quiz', panel: 'achievements' },
            toggleFavorite: false,
        });
        expect(applyCatalogueCommand(event, opened.panel).panel).toBeNull();
    });

    it('opens the leaderboard in place of another panel', () => {
        const result = applyCatalogueCommand(
            { command: 'activate', gameId: 'quiz', focus: 'leaderboard' },
            { gameId: 'quiz', panel: 'achievements' },
        );

        expect(result.panel).toEqual({ gameId: 'quiz', panel: 'leaderboard' });
    });

    it('toggles the favourite and keeps the open panel', () => {
        const open = { gameId: 'quiz', panel: 'achievements' } as const;

        expect(
            applyCatalogueCommand({ command: 'activate', gameId: 'quiz', focus: 'favorite' }, open),
        ).toEqual({ panel: open, toggleFavorite: true });
    });

    it('does nothing on the game itself, and Back closes everything', () => {
        const open = { gameId: 'quiz', panel: 'leaderboard' } as const;

        expect(
            applyCatalogueCommand({ command: 'activate', gameId: 'quiz', focus: 'game' }, open),
        ).toEqual({ panel: open, toggleFavorite: false });
        expect(
            applyCatalogueCommand({ command: 'back', gameId: 'quiz', focus: 'favorite' }, open),
        ).toEqual({ panel: null, toggleFavorite: false });
    });
});

describe('catalogue remote helpers', () => {
    it('gives the panel of one card only', () => {
        const open = { gameId: 'quiz', panel: 'leaderboard' } as const;

        expect(panelOf(open, 'quiz')).toBe('leaderboard');
        expect(panelOf(open, 'other')).toBeNull();
        expect(panelOf(null, 'quiz')).toBeNull();
    });

    it('announces the focused element, not the game itself', () => {
        expect(focusAnnouncement('favorite', 'Quiz')).toBe('Favori — Quiz');
        expect(focusAnnouncement('game', 'Quiz')).toBeNull();
    });
});
