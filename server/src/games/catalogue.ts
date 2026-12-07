import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { GameInfo } from 'common/gameManifest';
import { validateGameManifest } from '../core/gameManifest.js';

export class Catalogue {
    private readonly games: GameInfo[];

    constructor(
        games: GameInfo[],
        private readonly directories: ReadonlyMap<string, string> = new Map(),
    ) {
        this.games = [...games].sort((a, b) => a.name.localeCompare(b.name));
    }

    list(): GameInfo[] {
        return [...this.games];
    }

    get(id: string): GameInfo | undefined {
        return this.games.find((game) => game.id === id);
    }

    /** Real (symlink-resolved) directory of a catalogue game. */
    directory(id: string): string | undefined {
        return this.get(id) ? this.directories.get(id) : undefined;
    }
}

interface LoadedGame {
    info: GameInfo;
    directory: string;
}

function buildScreenUrl(id: string, screen: string): string {
    const segments = screen.split('/').map(encodeURIComponent).join('/');
    return `/games/${encodeURIComponent(id)}/${segments}`;
}

async function isFile(filePath: string): Promise<boolean> {
    try {
        return (await stat(filePath)).isFile();
    } catch {
        return false;
    }
}

async function readManifest(dir: string, folder: string): Promise<LoadedGame | undefined> {
    let raw: string;
    try {
        raw = await readFile(path.join(dir, folder, 'manifest.json'), 'utf-8');
    } catch {
        console.warn(`⚠️ Game "${folder}" skipped: manifest.json not found`);
        return undefined;
    }

    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        console.warn(`⚠️ Game "${folder}" skipped: manifest.json is not valid JSON`);
        return undefined;
    }

    const result = validateGameManifest(parsed);
    if (!result.ok) {
        console.warn(`⚠️ Game "${folder}" skipped: ${result.reason}`);
        return undefined;
    }
    if (result.manifest.id !== folder) {
        console.warn(
            `⚠️ Game "${folder}" skipped: id "${result.manifest.id}" must match the folder name`,
        );
        return undefined;
    }
    const { manifest } = result;
    if (!(await isFile(path.join(dir, folder, manifest.entry.screen)))) {
        console.warn(
            `⚠️ Game "${folder}" skipped: entry file "${manifest.entry.screen}" not found`,
        );
        return undefined;
    }
    let directory: string;
    try {
        directory = await realpath(path.join(dir, folder));
    } catch {
        console.warn(`⚠️ Game "${folder}" skipped: folder cannot be resolved`);
        return undefined;
    }
    return {
        info: { ...manifest, screenUrl: buildScreenUrl(manifest.id, manifest.entry.screen) },
        directory,
    };
}

export async function loadCatalogue(dir: string): Promise<Catalogue> {
    let entries;
    try {
        entries = await readdir(dir, { withFileTypes: true });
    } catch {
        console.warn(`⚠️ Games folder not found: ${dir}`);
        return new Catalogue([]);
    }

    const games: GameInfo[] = [];
    const directories = new Map<string, string>();
    for (const entry of entries) {
        if (!entry.isDirectory()) {
            continue;
        }

        const loaded = await readManifest(dir, entry.name);
        if (loaded) {
            games.push(loaded.info);
            directories.set(loaded.info.id, loaded.directory);
        }
    }
    return new Catalogue(games, directories);
}
