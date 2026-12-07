import type { GameInfo } from 'common/gameManifest';
import type { CatalogueState } from './Types/sharedTypes.js';

/**
 * Returns a copy of `game` whose `screenUrl` is absolute, resolved against `serverUrl`.
 * Without `serverUrl` (custom channel, game iframe), or when the URL cannot be resolved,
 * the game is returned unchanged.
 */
export function resolveGameUrl(game: GameInfo, serverUrl: string | undefined): GameInfo {
    if (serverUrl === undefined) {
        return game;
    }

    try {
        return { ...game, screenUrl: new URL(game.screenUrl, serverUrl).href };
    } catch {
        return game;
    }
}

/** Same as `resolveGameUrl`, for an optional game. */
export function resolveOptionalGameUrl(
    game: GameInfo | null,
    serverUrl: string | undefined,
): GameInfo | null {
    return game === null ? null : resolveGameUrl(game, serverUrl);
}

/** Same as `resolveGameUrl`, for every game of a catalogue. */
export function resolveCatalogueUrls(
    state: CatalogueState,
    serverUrl: string | undefined,
): CatalogueState {
    if (serverUrl === undefined) {
        return state;
    }

    return { ...state, games: state.games.map((game) => resolveGameUrl(game, serverUrl)) };
}
