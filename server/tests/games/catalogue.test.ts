import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Catalogue } from '../../src/games/catalogue.js';
import { loadCatalogue } from '../../src/games/catalogueLoader.js';

const realGames = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../games');
const watchdogFixtures = path.join(
    path.dirname(fileURLToPath(import.meta.url)),
    '../fixtures/watchdog-games',
);
const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/games');

afterEach(() => {
    vi.restoreAllMocks();
});

describe('loadCatalogue', () => {
    it('loads only the valid packages, sorted by name, and warns about the others', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const catalogue = await loadCatalogue(fixtures);

        expect(catalogue.list().map((game) => game.id)).toEqual(['zeta-game', 'alpha-game']);
        const warnings = warn.mock.calls.map((call) => String(call[0]));
        expect(warnings).toHaveLength(5);
        for (const folder of [
            'bad-json',
            'bad-manifest',
            'wrong-id',
            'no-manifest',
            'missing-entry',
        ]) {
            expect(warnings.some((w) => w.includes(`"${folder}"`))).toBe(true);
        }
        // The missing entry file is named, so the game developer knows what to fix
        expect(
            warnings.some((w) => w.includes('"missing-entry"') && w.includes('screen.html')),
        ).toBe(true);
    });

    it('returns an empty catalogue and warns when the folder does not exist', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const catalogue = await loadCatalogue(path.join(fixtures, 'missing'));

        expect(catalogue.list()).toEqual([]);
        expect(warn).toHaveBeenCalledTimes(1);
    });
});

describe('watchdog test games', () => {
    it('lists the frozen and the never-ready games as valid, without warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const catalogue = await loadCatalogue(watchdogFixtures);

        expect(
            catalogue
                .list()
                .map((game) => game.id)
                .sort(),
        ).toEqual(['frozen-game', 'no-ready-game']);
        expect(catalogue.get('frozen-game')?.screenUrl).toBe('/games/frozen-game/screen.html');
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('repository games', () => {
    it('loads the coucou-panique sample game without warning about it', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        const catalogue = await loadCatalogue(realGames);

        const game = catalogue.get('coucou-panique');
        expect(game?.name).toBe('Coucou Panique');
        expect(game?.screenUrl).toBe('/games/coucou-panique/screen.html');
        expect(warn.mock.calls.some((call) => String(call[0]).includes('coucou-panique'))).toBe(
            false,
        );
    });
});

describe('Catalogue', () => {
    it('finds a game by id and returns undefined for an unknown id', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const catalogue = await loadCatalogue(fixtures);

        expect(catalogue.get('alpha-game')?.name).toBe('Zeta Name');
        expect(catalogue.get('unknown')).toBeUndefined();
    });

    it('adds the URL of the screen page to each game', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const catalogue = await loadCatalogue(fixtures);

        expect(catalogue.get('alpha-game')?.screenUrl).toBe('/games/alpha-game/screen.html');
        expect(catalogue.list().map((game) => game.screenUrl)).toEqual([
            '/games/zeta-game/screen.html',
            '/games/alpha-game/screen.html',
        ]);
    });

    it('gives the real directory of a game, and none for unknown or invalid games', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        const catalogue = await loadCatalogue(fixtures);

        const directory = catalogue.directory('alpha-game');
        expect(directory).toBe(await realpath(path.join(fixtures, 'alpha-game')));
        expect(path.isAbsolute(directory as string)).toBe(true);
        expect(catalogue.directory('unknown')).toBeUndefined();
        expect(catalogue.directory('missing-entry')).toBeUndefined();
    });

    it('does not let callers change its list', () => {
        const catalogue = new Catalogue([]);
        catalogue.list().push({} as never);

        expect(catalogue.list()).toEqual([]);
    });
});
