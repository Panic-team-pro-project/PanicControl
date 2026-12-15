import path from 'node:path';

// A whole number of at least 1, or the fallback when the value is missing or invalid
export function readPositiveInteger(
    name: string,
    value: string | undefined,
    fallback: number,
): number {
    if (value === undefined || value.trim() === '') {
        return fallback;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        console.warn(`⚠️ ${name}=${value} is not a whole number of at least 1, using ${fallback}.`);
        return fallback;
    }

    return parsed;
}

function readInteger(name: string, fallback: number): number {
    return readPositiveInteger(name, process.env[name], fallback);
}

function readString(name: string, fallback: string): string {
    const value = process.env[name]?.trim();

    return value ? value : fallback;
}

function readPath(name: string, fallback: string): string {
    return path.resolve(process.cwd(), readString(name, fallback));
}

export const defaultMaxPlayersPerRoom = 8;
export const defaultMaxMessageBytes = 65536;

export const port = readInteger('PORT', 3000);

export const corsOrigin = readString('CORS_ORIGIN', '*');

export const mongoUrl = readString('MONGO_URL', 'mongodb://localhost:27017/panic-control');

export const maxPlayersPerRoom = readInteger('MAX_PLAYERS_PER_ROOM', defaultMaxPlayersPerRoom);

export const maxMessageBytes = readInteger('MAX_MESSAGE_BYTES', defaultMaxMessageBytes);

export const reconnectGraceMs = readInteger('RECONNECT_GRACE_MS', 30_000);

export const roomInactivityMs = readInteger('ROOM_INACTIVITY_MS', 15 * 60 * 1000);

export const roomCleanupIntervalMs = readInteger('ROOM_CLEANUP_INTERVAL_MS', 60 * 1000);

export const gamesDir = readPath('GAMES_DIR', '../games');

export const sdkBundlePath = readPath('SDK_BUNDLE_PATH', '../sdk/dist/panic-control-sdk.js');
