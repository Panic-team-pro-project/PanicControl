import { describe, expect, it } from 'vitest';
import {
    favoriteToggleLabel,
    favoriteToggleMessage,
    listFavoriteGames,
} from '../../../src/account/logic/favorites';

const games = [
    { id: 'coucou-panique', name: 'Coucou panique' },
    { id: 'quiz', name: 'Quiz' },
];

describe('listFavoriteGames', () => {
    it('lists only the favourite games, in the saved order', () => {
        expect(listFavoriteGames(games, ['quiz', 'coucou-panique'])).toEqual([
            { id: 'quiz', name: 'Quiz', available: true },
            { id: 'coucou-panique', name: 'Coucou panique', available: true },
        ]);
    });

    it('returns an empty list without favourites', () => {
        expect(listFavoriteGames(games, [])).toEqual([]);
    });

    it('keeps a removed game under its id, marked unavailable', () => {
        expect(listFavoriteGames(games, ['old-game'])).toEqual([
            { id: 'old-game', name: 'old-game', available: false },
        ]);
    });

    it('falls back to ids while the catalogue is loading', () => {
        expect(listFavoriteGames(null, ['quiz'])).toEqual([
            { id: 'quiz', name: 'quiz', available: false },
        ]);
    });
});

describe('favourite toggle texts', () => {
    it('names the action the button will do', () => {
        expect(favoriteToggleLabel('Quiz', false)).toBe('Ajouter Quiz aux favoris');
        expect(favoriteToggleLabel('Quiz', true)).toBe('Retirer Quiz des favoris');
    });

    it('announces the new state', () => {
        expect(favoriteToggleMessage('Quiz', true)).toBe('Quiz ajouté aux favoris');
        expect(favoriteToggleMessage('Quiz', false)).toBe('Quiz retiré des favoris');
    });
});
