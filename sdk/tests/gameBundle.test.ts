import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const bundlePath = resolve(dirname(fileURLToPath(import.meta.url)), '../dist/panic-control-sdk.js');

describe('game bundle', () => {
    beforeEach(() => {
        if (!existsSync(bundlePath)) {
            throw new Error(`${bundlePath} is missing: run \`cd sdk && npm run build\` first`);
        }
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.useRealTimers();
    });

    it('has no external import', () => {
        const text = readFileSync(bundlePath, 'utf8');

        expect(text).not.toMatch(/^\s*import\s/m);
        expect(text).not.toMatch(/\bfrom\s+['"]/);
        expect(text).not.toMatch(/\bimport\(/);
        expect(text).not.toMatch(/\brequire\(/);
        expect(text).not.toMatch(/socket\.io/);
        expect(text).not.toMatch(/class ControllerSDK\b/);
    });

    it('works in an iframe and refuses serverUrl', async () => {
        vi.useFakeTimers();
        const parent = { postMessage: vi.fn() };
        vi.stubGlobal('window', {
            parent,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
        });

        const bundle = (await import(pathToFileURL(bundlePath).href)) as Record<string, unknown>;
        const { ConsoleSDK, PanicControlError } = bundle as {
            ConsoleSDK: new (options?: object) => unknown;
            PanicControlError: unknown;
        };

        expect(ConsoleSDK).toBeTypeOf('function');
        expect(bundle).not.toHaveProperty('ControllerSDK');
        expect(PanicControlError).toBeTypeOf('function');

        expect(() => new ConsoleSDK()).not.toThrow();
        vi.advanceTimersByTime(1);
        expect(parent.postMessage).toHaveBeenCalledWith(
            { source: 'panic-control', version: 1, kind: 'emit', event: 'bridge:ready' },
            '*',
        );
        expect(() => new ConsoleSDK({ serverUrl: 'http://x' })).toThrow(
            'serverUrl is not supported in the game bundle',
        );
    });
});
