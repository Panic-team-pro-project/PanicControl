import { isNonEmptyString, isPlainObject } from '../validation/index.js';
import type { EndGamePayload, GameResult } from './gameResults.types.js';

function parseResult(input: unknown): GameResult | null {
    if (!isPlainObject(input)) {
        return null;
    }

    const { playerId, won, score } = input;
    if (!isNonEmptyString(playerId) || typeof won !== 'boolean') {
        return null;
    }
    if (score === undefined) {
        return { playerId, won };
    }
    if (typeof score !== 'number' || !Number.isFinite(score)) {
        return null;
    }

    return { playerId, won, score };
}

export function parseEndGamePayload(input: unknown): EndGamePayload | null {
    if (!isPlainObject(input) || !Array.isArray(input.results)) {
        return null;
    }

    const results: GameResult[] = [];
    const seen = new Set<string>();
    for (const entry of input.results as unknown[]) {
        const result = parseResult(entry);
        if (!result || seen.has(result.playerId)) {
            return null;
        }
        seen.add(result.playerId);
        results.push(result);
    }

    return { results };
}
