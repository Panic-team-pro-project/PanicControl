import { describe, expect, it } from 'vitest';
import type { GameInfo } from 'common/gameManifest';
import {
    resolveCatalogueUrls,
    resolveGameUrl,
    resolveOptionalGameUrl,
} from '../../src/shared/gameUrls.js';

const GAME: GameInfo = {
    id: 'duo',
    name: 'Duo',
    version: '1.0.0',
    minPlayers: 2,
    maxPlayers: 2,
    durationMinutes: 5,
    controllerComponents: ['button'],
    accessibilityFeatures: [],
    entry: { screen: 'screen.html' },
    screenUrl: '/games/duo/screen.html',
};

describe('game URLs', () => {
    it('resolves a game against the server URL without mutating it', () => {
        const resolved = resolveGameUrl(GAME, 'http://host:3000');

        expect(resolved).toEqual({ ...GAME, screenUrl: 'http://host:3000/games/duo/screen.html' });
        expect(resolved).not.toBe(GAME);
        expect(GAME.screenUrl).toBe('/games/duo/screen.html');
    });

    it('leaves the game unchanged without a server URL', () => {
        expect(resolveGameUrl(GAME, undefined)).toBe(GAME);
    });

    it('keeps the original value when the URL cannot be resolved', () => {
        expect(resolveGameUrl(GAME, 'not a url')).toBe(GAME);
    });

    it('handles null and whole catalogues', () => {
        expect(resolveOptionalGameUrl(null, 'http://host:3000')).toBeNull();
        expect(
            resolveCatalogueUrls({ games: [GAME], selectedGameId: 'duo' }, 'http://host:3000'),
        ).toEqual({
            games: [{ ...GAME, screenUrl: 'http://host:3000/games/duo/screen.html' }],
            selectedGameId: 'duo',
        });
    });
});
