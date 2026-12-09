import { cp, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { gameCsp } from '../../src/api/gameFiles.js';
import { createApp } from '../../src/api/routes.js';
import { loadCatalogue } from '../../src/games/catalogueLoader.js';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '../fixtures/games');

let tmp: string;
let sdkBundle: string;
const servers: http.Server[] = [];

beforeAll(async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    tmp = await mkdtemp(path.join(os.tmpdir(), 'panic-games-'));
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

async function start(gamesDir: string, sdkBundlePath = sdkBundle): Promise<number> {
    const app = createApp({ catalogue: await loadCatalogue(gamesDir), sdkBundlePath });
    const server = http.createServer(app);
    servers.push(server);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return (server.address() as AddressInfo).port;
}

// Raw request: the path is sent as is, without any normalisation
function rawGet(port: number, rawPath: string): Promise<number | undefined> {
    return new Promise((resolve, reject) => {
        http.get({ host: '127.0.0.1', port, path: rawPath }, (res) => {
            res.resume();
            resolve(res.statusCode);
        }).on('error', reject);
    });
}

describe('GET /games/:id/*path', () => {
    it('serves a file of a catalogue game with its type and security headers', async () => {
        const port = await start(fixtures);

        const res = await fetch(`http://127.0.0.1:${port}/games/alpha-game/screen.html`);

        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('text/html');
        expect(res.headers.get('access-control-allow-origin')).toBe('*');
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
        expect(res.headers.get('content-security-policy')).toBe(gameCsp);
        expect(gameCsp).not.toContain('frame-ancestors');
    });

    it('serves scripts as text/javascript', async () => {
        const port = await start(fixtures);

        const res = await fetch(`http://127.0.0.1:${port}/games/alpha-game/main.js`);

        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toContain('text/javascript');
    });

    it('answers 404 for a folder that is not a catalogue game', async () => {
        const port = await start(fixtures);

        const invalid = await fetch(`http://127.0.0.1:${port}/games/missing-entry/manifest.json`);
        const unknown = await fetch(`http://127.0.0.1:${port}/games/unknown/screen.html`);

        expect(invalid.status).toBe(404);
        expect(unknown.status).toBe(404);
        expect(await invalid.text()).toBe(await unknown.text());
    });

    it('answers 404 for path traversal, raw or encoded', async () => {
        const port = await start(fixtures);

        for (const rawPath of [
            '/games/alpha-game/../zeta-game/screen.html',
            '/games/alpha-game/%2e%2e/zeta-game/screen.html',
            '/games/alpha-game/%2E%2E%2Fzeta-game%2Fscreen.html',
            '/games/alpha-game/../../README.txt',
            '/games/alpha-game/%2e%2e%2fbad-json%2fmanifest.json',
            '/games/alpha-game/%2e/screen.html',
            '/games/alpha-game//screen.html',
            '/games/alpha-game/..%5czeta-game%5cscreen.html',
            '/games/alpha-game/screen.html%00',
            '/games/alpha-game/sub%2f..%2fscreen.html',
        ]) {
            expect(await rawGet(port, rawPath), rawPath).toBe(404);
        }
    });

    it('answers 404 for a directory', async () => {
        const port = await start(fixtures);

        expect(await rawGet(port, '/games/alpha-game/')).toBe(404);
        expect(await rawGet(port, '/games/alpha-game')).toBe(404);
        expect(await rawGet(port, '/games/zeta-game/sub')).toBe(404);
    });

    it('serves games from a folder under a dot-directory, but not their dotfiles', async () => {
        const gamesDir = path.join(tmp, '.hidden', 'games');
        await mkdir(gamesDir, { recursive: true });
        await cp(path.join(fixtures, 'alpha-game'), path.join(gamesDir, 'alpha-game'), {
            recursive: true,
        });
        await writeFile(path.join(gamesDir, 'alpha-game', '.secret'), 'secret');
        const port = await start(gamesDir);

        expect(await rawGet(port, '/games/alpha-game/screen.html')).toBe(200);
        expect(await rawGet(port, '/games/alpha-game/.secret')).toBe(404);
    });

    it('answers 404 for a symlink that leaves the game folder', async () => {
        const gamesDir = path.join(tmp, 'games');
        await mkdir(gamesDir);
        await cp(path.join(fixtures, 'alpha-game'), path.join(gamesDir, 'alpha-game'), {
            recursive: true,
        });
        const outside = path.join(tmp, 'secret.html');
        await writeFile(outside, '<p>secret</p>');
        await symlink(outside, path.join(gamesDir, 'alpha-game', 'leak.html'));
        const port = await start(gamesDir);

        expect(await rawGet(port, '/games/alpha-game/leak.html')).toBe(404);
        expect(await rawGet(port, '/games/alpha-game/screen.html')).toBe(200);
    });
});

describe('GET /sdk/panic-control-sdk.js', () => {
    it('serves the SDK bundle', async () => {
        const port = await start(fixtures);

        const res = await fetch(`http://127.0.0.1:${port}/sdk/panic-control-sdk.js`);

        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
        expect(res.headers.get('access-control-allow-origin')).toBe('*');
        expect(res.headers.get('x-content-type-options')).toBe('nosniff');
        expect(res.headers.get('cross-origin-resource-policy')).toBe('cross-origin');
        expect(res.headers.get('cache-control')).toBe('no-cache');
        expect(await res.text()).toBe('export const sdk = true;');
    });

    it('answers 404 when the bundle does not exist', async () => {
        const port = await start(fixtures, path.join(tmp, 'missing.js'));

        const res = await fetch(`http://127.0.0.1:${port}/sdk/panic-control-sdk.js`);

        expect(res.status).toBe(404);
    });
});

describe('GET /', () => {
    it('still answers the health check', async () => {
        const port = await start(fixtures);

        const res = await fetch(`http://127.0.0.1:${port}/`);

        expect(res.status).toBe(200);
    });
});
