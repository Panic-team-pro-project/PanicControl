import { describe, expect, it } from 'vitest';
import {
    catalogueFocusOptions,
    isCatalogueFocus,
    moveCatalogueFocus,
    parseCatalogueCommandPayload,
    parseConsoleAccountPayload,
} from '../../catalogue/catalogue.js';

const withAchievements = { achievements: [{}] };

describe('catalogueFocusOptions', () => {
    it('offers only the game without a selection', () => {
        expect(catalogueFocusOptions(null, true)).toEqual(['game']);
    });

    it('adds achievements when the game declares some', () => {
        expect(catalogueFocusOptions(withAchievements, false)).toEqual(['game', 'achievements']);
        expect(catalogueFocusOptions({ achievements: [] }, false)).toEqual(['game']);
        expect(catalogueFocusOptions({}, false)).toEqual(['game']);
    });

    it('adds favourite and leaderboard when the console is signed in', () => {
        expect(catalogueFocusOptions(withAchievements, true)).toEqual([
            'game',
            'achievements',
            'favorite',
            'leaderboard',
        ]);
        expect(catalogueFocusOptions({}, true)).toEqual(['game', 'favorite', 'leaderboard']);
    });
});

describe('moveCatalogueFocus', () => {
    const options = ['game', 'favorite', 'leaderboard'] as const;

    it('moves one step and stops at both ends', () => {
        expect(moveCatalogueFocus(options, 'game', 1)).toBe('favorite');
        expect(moveCatalogueFocus(options, 'leaderboard', 1)).toBe('leaderboard');
        expect(moveCatalogueFocus(options, 'favorite', -1)).toBe('game');
        expect(moveCatalogueFocus(options, 'game', -1)).toBe('game');
    });

    it('starts from the game when the current focus is not offered', () => {
        expect(moveCatalogueFocus(options, 'achievements', 1)).toBe('favorite');
    });
});

describe('catalogue payloads', () => {
    it('recognises the focus values', () => {
        expect(isCatalogueFocus('leaderboard')).toBe(true);
        expect(isCatalogueFocus('settings')).toBe(false);
    });

    it('parses a catalogue command', () => {
        expect(parseCatalogueCommandPayload({ command: 'activate' })).toEqual({
            command: 'activate',
        });
        expect(parseCatalogueCommandPayload({ command: 'back' })).toEqual({ command: 'back' });
        expect(parseCatalogueCommandPayload({ command: 'start' })).toBeNull();
        expect(parseCatalogueCommandPayload('activate')).toBeNull();
    });

    it('parses the console account state', () => {
        expect(parseConsoleAccountPayload({ signedIn: true })).toEqual({ signedIn: true });
        expect(parseConsoleAccountPayload({ signedIn: 'yes' })).toBeNull();
        expect(parseConsoleAccountPayload(null)).toBeNull();
    });
});
