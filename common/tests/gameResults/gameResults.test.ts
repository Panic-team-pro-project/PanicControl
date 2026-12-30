import { describe, expect, it } from 'vitest';
import { parseEndGamePayload } from '../../gameResults/gameResults.js';

describe('parseEndGamePayload', () => {
    it('accepts results with and without a score', () => {
        const parsed = parseEndGamePayload({
            results: [
                { playerId: 'a', won: true, score: 12 },
                { playerId: 'b', won: false },
            ],
        });

        expect(parsed).toEqual({
            results: [
                { playerId: 'a', won: true, score: 12 },
                { playerId: 'b', won: false },
            ],
        });
        expect(parsed?.results[1]).not.toHaveProperty('score');
    });

    it('accepts a zero or negative score and an empty list', () => {
        expect(parseEndGamePayload({ results: [{ playerId: 'a', won: false, score: 0 }] })).toEqual(
            { results: [{ playerId: 'a', won: false, score: 0 }] },
        );
        expect(parseEndGamePayload({ results: [] })).toEqual({ results: [] });
    });

    it('strips unknown keys and returns a fresh object', () => {
        const input = { results: [{ playerId: 'a', won: true, extra: 1 }], other: 2 };
        const parsed = parseEndGamePayload(input);

        expect(parsed).toEqual({ results: [{ playerId: 'a', won: true }] });
        expect(parsed).not.toBe(input);
    });

    it.each([
        ['null', null],
        ['a string', 'x'],
        ['an array', []],
        ['missing results', {}],
        ['results not an array', { results: {} }],
        ['an entry not an object', { results: ['a'] }],
        ['an entry that is null', { results: [null] }],
        ['an empty playerId', { results: [{ playerId: '', won: true }] }],
        ['a non-string playerId', { results: [{ playerId: 1, won: true }] }],
        ['a non-boolean won', { results: [{ playerId: 'a', won: 1 }] }],
        ['a missing won', { results: [{ playerId: 'a' }] }],
        ['a NaN score', { results: [{ playerId: 'a', won: true, score: NaN }] }],
        ['an Infinity score', { results: [{ playerId: 'a', won: true, score: Infinity }] }],
        ['a string score', { results: [{ playerId: 'a', won: true, score: '3' }] }],
        ['a null score', { results: [{ playerId: 'a', won: true, score: null }] }],
        [
            'a duplicate playerId',
            {
                results: [
                    { playerId: 'a', won: true },
                    { playerId: 'a', won: false },
                ],
            },
        ],
    ])('refuses %s', (_label, input) => {
        expect(parseEndGamePayload(input)).toBeNull();
    });
});
