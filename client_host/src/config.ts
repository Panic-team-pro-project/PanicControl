// Runtime configuration, read from the environment. See .env.example for each variable.
import { defaultLoadTimeoutMs } from './console/logic/gameWatchdog';

const defaultServerPort = 3000;

export const serverUrl =
    import.meta.env.VITE_SERVER_URL ||
    `${window.location.protocol}//${window.location.hostname}:${defaultServerPort}`;

export const publicUrl = import.meta.env.VITE_PUBLIC_URL || window.location.origin;

// Turns on the SDK debug logs (connections, refused requests) in the browser console.
export const sdkDebug = import.meta.env.VITE_SDK_DEBUG === 'true';

function readPositiveInteger(name: string, value: string | undefined, fallback: number): number {
    if (value === undefined || value.trim() === '') {
        return fallback;
    }

    const parsed = Number(value);
    if (!Number.isInteger(parsed) || parsed < 1) {
        console.warn(`${name}=${value} is not a whole number of at least 1, using ${fallback}.`);
        return fallback;
    }

    return parsed;
}

// How long the console waits for a game to load before stopping it.
export const gameLoadTimeoutMs = readPositiveInteger(
    'VITE_GAME_LOAD_TIMEOUT_MS',
    import.meta.env.VITE_GAME_LOAD_TIMEOUT_MS,
    defaultLoadTimeoutMs,
);
