import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { GameInfo } from 'common/gameManifest';
import { Catalogue } from './catalogue.js';
import { validateGameManifest } from './manifestValidator.js';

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

function skip(folder: string, reason: string): undefined {
    console.warn(`⚠️ Game "${folder}" skipped: ${reason}`);

    return undefined;
}

async function readJson(file: string): Promise<{ value: unknown } | string> {
    let raw: string;
    try {
        raw = await readFile(file, 'utf-8');
    } catch {
        return 'manifest.json not found';
    }
    try {
        return { value: JSON.parse(raw) as unknown };
    } catch {
        return 'manifest.json is not valid JSON';
    }
}

async function readManifest(dir: string, folder: string): Promise<LoadedGame | undefined> {
    const json = await readJson(path.join(dir, folder, 'manifest.json'));
    if (typeof json === 'string') {
        return skip(folder, json);
    }

    const result = validateGameManifest(json.value);
    if (!result.ok) {
        return skip(folder, result.reason);
    }
    const { manifest } = result;
    if (manifest.id !== folder) {
        return skip(folder, `id "${manifest.id}" must match the folder name`);
    }
    for (const warning of result.warnings ?? []) {
        console.warn(`⚠️ Game "${folder}": achievement skipped — ${warning}`);
    }
    if (!(await isFile(path.join(dir, folder, manifest.entry.screen)))) {
        return skip(folder, `entry file "${manifest.entry.screen}" not found`);
    }

    let directory: string;
    try {
        directory = await realpath(path.join(dir, folder));
    } catch {
        return skip(folder, 'folder cannot be resolved');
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
