import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ApiErrorCodes, apiErrorMessages } from 'common/accounts';
import type { GamesListResponse } from 'common/gameManifest';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/api/routes.js';
import { loadCatalogue } from '../../src/games/catalogueLoader.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/games');
let tmp: string;
let sdkBundle: string;
const servers: http.Server[] = [];

beforeAll(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    tmp = await mkdtemp(path.join(os.tmpdir(), 'panic-catalogue-'));
    sdkBundle = path.join(tmp, 'sdk.js');
    await writeFile(sdkBundle, 'export const sdk = true;');
});

afterEach(async () => {
    await Promise.all(
        servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))),
    );
});

afterAll(async () => {
    vi.restoreAllMocks();
    await rm(tmp, { recursive: true, force: true });
});

async function start(): Promise<string> {
    const app = createApp({ catalogue: await loadCatalogue(fixtures), sdkBundlePath: sdkBundle });
    const server = http.createServer(app);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

    return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe('GET /api/games', () => {
    it('lists the games sorted by name with only id and name', async () => {
        const base = await start();

        const res = await fetch(`${base}/api/games`);
        const body = (await res.json()) as GamesListResponse;

        expect(res.status).toBe(200);
        expect(res.headers.get('access-control-allow-origin')).not.toBeNull();
        expect(body.games.length).toBeGreaterThan(0);
        expect(body.games.map((game) => game.id)).toContain('alpha-game');
        const names = body.games.map((game) => game.name);
        expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
        for (const game of body.games) {
            expect(Object.keys(game).sort()).toEqual(['id', 'name']);
        }
    });
});

describe('GET /api/games achievements', () => {
    it('exposes the achievements of a game that declares them only', async () => {
        const dir = await mkdtemp(path.join(tmp, 'games-'));
        const manifest = {
            version: '1.0.0',
            minPlayers: 1,
            maxPlayers: 2,
            durationMinutes: 5,
            controllerComponents: ['button'],
            accessibilityFeatures: [],
            entry: { screen: 'screen.html' },
        };
        const achievements = [{ id: 'first-win', name: 'First win', description: 'Win a match' }];
        for (const [id, extra] of [
            ['with-achievements', { achievements }],
            ['without-achievements', {}],
        ] as const) {
            await mkdir(path.join(dir, id));
            await writeFile(path.join(dir, id, 'screen.html'), '<html></html>');
            await writeFile(
                path.join(dir, id, 'manifest.json'),
                JSON.stringify({ ...manifest, id, name: id, ...extra }),
            );
        }
        const app = createApp({ catalogue: await loadCatalogue(dir), sdkBundlePath: sdkBundle });
        const server = http.createServer(app);
        servers.push(server);
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

        const body = (await (await fetch(`${base}/api/games`)).json()) as GamesListResponse;

        expect(body.games).toEqual([
            { id: 'with-achievements', name: 'with-achievements', achievements },
            { id: 'without-achievements', name: 'without-achievements' },
        ]);
    });
});

describe('unknown /api routes', () => {
    it('answers 404 JSON NOT_FOUND for unknown paths and methods', async () => {
        const base = await start();
        const expected = {
            error: ApiErrorCodes.notFound,
            message: apiErrorMessages[ApiErrorCodes.notFound],
        };

        const unknown = await fetch(`${base}/api/unknown`);
        const wrongMethod = await fetch(`${base}/api/games`, { method: 'POST' });

        expect(unknown.status).toBe(404);
        expect(unknown.headers.get('access-control-allow-origin')).not.toBeNull();
        expect(await unknown.json()).toEqual(expected);
        expect(wrongMethod.status).toBe(404);
        expect(await wrongMethod.json()).toEqual(expected);
    });

    it('does not intercept game files, the SDK bundle or the root', async () => {
        const base = await start();

        const game = await fetch(`${base}/games/alpha-game/screen.html`);
        const sdk = await fetch(`${base}/sdk/panic-control-sdk.js`);
        const root = await fetch(`${base}/`);

        expect(game.status).toBe(200);
        expect(sdk.status).toBe(200);
        expect(root.status).toBe(200);
    });
});
