import { isPlainObject } from '../validation/index.js';
import type {
    CatalogueCommand,
    CatalogueCommandPayload,
    CatalogueFocus,
    ConsoleAccountPayload,
} from './catalogue.types.js';

/** Focusable elements of a catalogue card, in screen order. */
export const catalogueFocuses = ['game', 'achievements', 'favorite', 'leaderboard'] as const;

export const catalogueCommands = ['activate', 'back'] as const;

/**
 * Elements the host can focus on a card: the game itself, its achievements when it declares
 * some, and the favourite and leaderboard buttons when the console is signed in to an account.
 */
export function catalogueFocusOptions(
    game: { achievements?: readonly unknown[] } | null,
    consoleSignedIn: boolean,
): CatalogueFocus[] {
    if (game === null) {
        return ['game'];
    }

    return catalogueFocuses.filter((focus) => {
        if (focus === 'achievements') {
            return (game.achievements?.length ?? 0) > 0;
        }
        if (focus === 'favorite' || focus === 'leaderboard') {
            return consoleSignedIn;
        }

        return true;
    });
}

/** Moves the focus one step in `options`, clamped at both ends. */
export function moveCatalogueFocus(
    options: readonly CatalogueFocus[],
    current: CatalogueFocus,
    step: -1 | 1,
): CatalogueFocus {
    const index = Math.max(options.indexOf(current), 0);

    return options[Math.min(Math.max(index + step, 0), options.length - 1)] ?? 'game';
}

export function isCatalogueFocus(value: unknown): value is CatalogueFocus {
    return catalogueFocuses.some((focus) => focus === value);
}

export function parseCatalogueCommandPayload(input: unknown): CatalogueCommandPayload | null {
    if (!isPlainObject(input)) {
        return null;
    }

    const { command } = input;

    return catalogueCommands.some((known) => known === command)
        ? { command: command as CatalogueCommand }
        : null;
}

export function parseConsoleAccountPayload(input: unknown): ConsoleAccountPayload | null {
    if (!isPlainObject(input) || typeof input.signedIn !== 'boolean') {
        return null;
    }

    return { signedIn: input.signedIn };
}
