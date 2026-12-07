import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import type { Catalogue } from '../games/catalogue.js';

export const GAME_CSP =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; " +
    "connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; " +
    "form-action 'none'";

export interface GameFileRoutesOptions {
    catalogue: Catalogue;
    sdkBundlePath: string;
}

function setCrossOriginHeaders(res: Response): void {
    res.set({
        'Access-Control-Allow-Origin': '*',
        'X-Content-Type-Options': 'nosniff',
        'Cross-Origin-Resource-Policy': 'cross-origin',
    });
}

function notFound(res: Response): void {
    res.status(404).type('text/plain').send('Not found');
}

function isSafeSegment(segment: unknown): segment is string {
    return (
        typeof segment === 'string' &&
        segment !== '' &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.includes('/') &&
        !segment.includes('\\') &&
        !segment.includes('\0')
    );
}

async function resolveGameFile(
    gameDir: string,
    segments: readonly string[],
): Promise<string | undefined> {
    try {
        const target = await realpath(path.join(gameDir, ...segments));
        if (!target.startsWith(gameDir + path.sep)) {
            return undefined;
        }

        return (await stat(target)).isFile() ? target : undefined;
    } catch {
        return undefined;
    }
}

export function setupGameFileRoutes(
    app: Express,
    { catalogue, sdkBundlePath }: GameFileRoutesOptions,
): void {
    app.get('/games/:id/*path', async (req: Request, res: Response) => {
        setCrossOriginHeaders(res);
        const id = req.params.id;
        const segments: unknown = req.params.path;
        const gameDir = typeof id === 'string' ? catalogue.directory(id) : undefined;
        if (
            gameDir === undefined ||
            !Array.isArray(segments) ||
            segments.length === 0 ||
            !segments.every(isSafeSegment)
        ) {
            notFound(res);
            return;
        }

        const file = await resolveGameFile(gameDir, segments);
        if (file === undefined) {
            notFound(res);
            return;
        }

        res.set('Content-Security-Policy', GAME_CSP);
        res.sendFile(
            path.relative(gameDir, file),
            { root: gameDir, dotfiles: 'ignore' },
            (error) => {
                if (error && !res.headersSent) {
                    notFound(res);
                }
            },
        );
    });

    app.get('/sdk/panic-control-sdk.js', (req: Request, res: Response) => {
        setCrossOriginHeaders(res);
        res.set({
            'Content-Type': 'text/javascript; charset=utf-8',
            'Cache-Control': 'no-cache',
        });
        res.sendFile(sdkBundlePath, { dotfiles: 'allow', cacheControl: false }, (error) => {
            if (error && !res.headersSent) {
                notFound(res);
            }
        });
    });
}
