import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPositiveInteger, readSecret } from '../src/config.js';

afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
    vi.restoreAllMocks();
});

describe('readPositiveInteger', () => {
    it('reads a whole number', () => {
        expect(readPositiveInteger('LIMIT', '2', 8)).toBe(2);
    });

    it('uses the fallback when the value is missing or empty', () => {
        expect(readPositiveInteger('LIMIT', undefined, 8)).toBe(8);
        expect(readPositiveInteger('LIMIT', '  ', 8)).toBe(8);
    });

    it('uses the fallback and warns when the value is not a whole number of at least 1', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        for (const value of ['0', '-3', '2.5', 'eight']) {
            expect(readPositiveInteger('LIMIT', value, 8)).toBe(8);
        }
        expect(warn).toHaveBeenCalledTimes(4);
    });
});

describe('MAX_PLAYERS_PER_ROOM', () => {
    it('is 8 when the variable is not set', async () => {
        vi.stubEnv('MAX_PLAYERS_PER_ROOM', '');

        const { maxPlayersPerRoom } = await import('../src/config.js');

        expect(maxPlayersPerRoom).toBe(8);
    });

    it('comes from the environment, and becomes the limit of new rooms', async () => {
        vi.stubEnv('MAX_PLAYERS_PER_ROOM', '2');

        const { maxPlayersPerRoom } = await import('../src/config.js');
        const { Room } = await import('../src/rooms/room.js');

        expect(maxPlayersPerRoom).toBe(2);
        expect(new Room('ABC123', 'console-socket').maxPlayers).toBe(2);
    });
});

describe('MAX_MESSAGE_BYTES', () => {
    it('is 65536 when the variable is not set', async () => {
        vi.stubEnv('MAX_MESSAGE_BYTES', '');

        const { maxMessageBytes } = await import('../src/config.js');

        expect(maxMessageBytes).toBe(65536);
    });

    it('comes from the environment', async () => {
        vi.stubEnv('MAX_MESSAGE_BYTES', '1000');

        const { maxMessageBytes } = await import('../src/config.js');

        expect(maxMessageBytes).toBe(1000);
    });

    it('falls back to the default and warns when the value is invalid', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.stubEnv('MAX_MESSAGE_BYTES', '-5');

        const { maxMessageBytes } = await import('../src/config.js');

        expect(maxMessageBytes).toBe(65536);
        expect(warn).toHaveBeenCalled();
    });
});

describe('GAMES_DIR', () => {
    it('defaults to the games folder next to the server folder, as an absolute path', async () => {
        vi.stubEnv('GAMES_DIR', '');

        const { gamesDir } = await import('../src/config.js');

        expect(path.isAbsolute(gamesDir)).toBe(true);
        expect(gamesDir).toBe(path.resolve(process.cwd(), '../games'));
    });

    it('comes from the environment, resolved from the working directory', async () => {
        vi.stubEnv('GAMES_DIR', 'custom/games');

        const { gamesDir } = await import('../src/config.js');

        expect(gamesDir).toBe(path.resolve(process.cwd(), 'custom/games'));
    });
});

describe('SDK_BUNDLE_PATH', () => {
    it('defaults to the SDK build output next to the server folder, as an absolute path', async () => {
        vi.stubEnv('SDK_BUNDLE_PATH', '');

        const { sdkBundlePath } = await import('../src/config.js');

        expect(path.isAbsolute(sdkBundlePath)).toBe(true);
        expect(sdkBundlePath).toBe(path.resolve(process.cwd(), '../sdk/dist/panic-control-sdk.js'));
    });

    it('comes from the environment, resolved from the working directory', async () => {
        vi.stubEnv('SDK_BUNDLE_PATH', 'custom/sdk.js');

        const { sdkBundlePath } = await import('../src/config.js');

        expect(sdkBundlePath).toBe(path.resolve(process.cwd(), 'custom/sdk.js'));
    });
});

describe('PORT, CORS_ORIGIN, RECONNECT_GRACE_MS, ROOM_INACTIVITY_MS and ROOM_CLEANUP_INTERVAL_MS', () => {
    it('use their defaults when the variables are not set', async () => {
        for (const name of [
            'PORT',
            'CORS_ORIGIN',
            'RECONNECT_GRACE_MS',
            'ROOM_INACTIVITY_MS',
            'ROOM_CLEANUP_INTERVAL_MS',
        ]) {
            vi.stubEnv(name, '');
        }

        const config = await import('../src/config.js');

        expect(config.port).toBe(3000);
        expect(config.corsOrigin).toBe('*');
        expect(config.reconnectGraceMs).toBe(30_000);
        expect(config.roomInactivityMs).toBe(15 * 60 * 1000);
        expect(config.roomCleanupIntervalMs).toBe(60 * 1000);
    });

    it('come from the environment', async () => {
        vi.stubEnv('PORT', '4000');
        vi.stubEnv('CORS_ORIGIN', ' http://192.168.1.20:8080 ');
        vi.stubEnv('RECONNECT_GRACE_MS', '5000');
        vi.stubEnv('ROOM_INACTIVITY_MS', '60000');
        vi.stubEnv('ROOM_CLEANUP_INTERVAL_MS', '10000');

        const config = await import('../src/config.js');

        expect(config.port).toBe(4000);
        expect(config.corsOrigin).toBe('http://192.168.1.20:8080');
        expect(config.reconnectGraceMs).toBe(5000);
        expect(config.roomInactivityMs).toBe(60000);
        expect(config.roomCleanupIntervalMs).toBe(10000);
    });
});

describe('mongoUrl', () => {
    it('defaults to a local database', async () => {
        const config = await import('../src/config.js');

        expect(config.mongoUrl).toBe('mongodb://localhost:27017/panic-control');
    });

    it('reads MONGO_URL', async () => {
        vi.stubEnv('MONGO_URL', 'mongodb://mongo:27017/other');

        const config = await import('../src/config.js');

        expect(config.mongoUrl).toBe('mongodb://mongo:27017/other');
    });

    it('uses the default when MONGO_URL is blank', async () => {
        vi.stubEnv('MONGO_URL', '   ');

        const config = await import('../src/config.js');

        expect(config.mongoUrl).toBe('mongodb://localhost:27017/panic-control');
    });
});

describe('readSecret', () => {
    it('returns null and warns when the secret is missing or blank', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(readSecret('JWT_SECRET', undefined)).toBeNull();
        expect(readSecret('JWT_SECRET', '   ')).toBeNull();
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it('returns null and warns when the secret is too short', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(readSecret('JWT_SECRET', 'a'.repeat(31))).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('returns the trimmed secret when long enough', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

        expect(readSecret('JWT_SECRET', ` ${'a'.repeat(32)} `)).toBe('a'.repeat(32));
        expect(warn).not.toHaveBeenCalled();
    });
});
