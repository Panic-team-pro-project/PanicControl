import {
    accessibilityFeatures,
    controllerComponents,
    type GameEntry,
    type GameManifest,
} from 'common/gameManifest';
import { isPlainObject } from 'common/validation';
import { maxPlayersPerRoom } from '../config.js';
import { readAchievements } from './achievementsValidator.js';

type ManifestResult =
    { ok: true; manifest: GameManifest; warnings?: string[] } | { ok: false; reason: string };

const idPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const versionPattern = /^\d+\.\d+\.\d+$/;
const maxEntryLength = 200;
const maxDurationMinutes = 180;
const maxDescriptionLength = 200;

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

function readList<T extends string>(
    value: unknown,
    allowed: readonly T[],
    allowEmpty: boolean,
): T[] | undefined {
    if (!Array.isArray(value) || (!allowEmpty && value.length === 0)) {
        return undefined;
    }

    const items: T[] = [];
    for (const item of value) {
        const known = allowed.find((candidate) => candidate === item);
        if (known === undefined || items.includes(known)) {
            return undefined;
        }

        items.push(known);
    }

    return items;
}

function readEntryPath(value: unknown): string | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }

    const path = value.startsWith('./') ? value.slice(2) : value;
    if (
        path.length < 1 ||
        path.length > maxEntryLength ||
        path.startsWith('/') ||
        /[\\:?#]/.test(path) ||
        !path.endsWith('.html')
    ) {
        return undefined;
    }

    const segments = path.split('/');
    if (segments.some((segment) => segment === '' || segment === '.' || segment === '..')) {
        return undefined;
    }

    return path;
}

function readEntry(value: unknown): GameEntry | { error: string } {
    if (!isPlainObject(value)) {
        return { error: 'entry must be an object with screen' };
    }

    const unknownKey = Object.keys(value).find((key) => key !== 'screen');
    if (unknownKey !== undefined) {
        return { error: `entry has an unknown key "${unknownKey}"` };
    }

    const screen = readEntryPath(value.screen);
    if (screen === undefined) {
        return {
            error: 'entry.screen must be a relative path to an .html file inside the game folder',
        };
    }

    return { screen };
}

function validateBaseInfos(
    id: unknown,
    version: unknown,
    name: string,
): ManifestResult | { ok: true } {
    if (typeof id !== 'string' || id.length < 3 || id.length > 40 || !idPattern.test(id)) {
        return { ok: false, reason: 'id must be kebab-case, 3 to 40 characters' };
    }

    if (typeof version !== 'string' || !versionPattern.test(version)) {
        return { ok: false, reason: 'version must look like 1.0.0' };
    }

    if (name.length < 1 || name.length > 50) {
        return { ok: false, reason: 'name must be 1 to 50 characters' };
    }

    return { ok: true };
}

function validatePlayers(
    minPlayers: unknown,
    maxPlayers: unknown,
    maxRoomPlayers: number,
): ManifestResult | { ok: true } {
    if (!isIntegerInRange(minPlayers, 1, maxRoomPlayers)) {
        return {
            ok: false,
            reason: `minPlayers must be a whole number from 1 to ${maxRoomPlayers}`,
        };
    }
    if (!isIntegerInRange(maxPlayers, 1, maxRoomPlayers)) {
        return {
            ok: false,
            reason: `maxPlayers must be a whole number from 1 to ${maxRoomPlayers}`,
        };
    }
    if (minPlayers > maxPlayers) {
        return { ok: false, reason: 'minPlayers must not be greater than maxPlayers' };
    }

    return { ok: true };
}

export function validateGameManifest(
    input: unknown,
    maxRoomPlayers: number = maxPlayersPerRoom,
): ManifestResult {
    if (!isPlainObject(input)) {
        return { ok: false, reason: 'manifest must be an object' };
    }

    const raw = input;
    const { id, version, description } = raw;
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    const baseInfosValidation = validateBaseInfos(id, version, name);
    if (baseInfosValidation.ok === false) {
        return baseInfosValidation;
    }

    const { minPlayers, maxPlayers, durationMinutes } = raw;
    const playersValidation = validatePlayers(minPlayers, maxPlayers, maxRoomPlayers);
    if (playersValidation.ok === false) {
        return playersValidation;
    }

    if (!isIntegerInRange(durationMinutes, 1, maxDurationMinutes)) {
        return {
            ok: false,
            reason: `durationMinutes must be a whole number from 1 to ${maxDurationMinutes}`,
        };
    }

    const components = readList(raw.controllerComponents, controllerComponents, false);
    if (!components) {
        return {
            ok: false,
            reason: `controllerComponents must be a non-empty list of unique values among ${controllerComponents.join(', ')}`,
        };
    }

    const features = readList(raw.accessibilityFeatures, accessibilityFeatures, true);
    if (!features) {
        return {
            ok: false,
            reason: `accessibilityFeatures must be a list of unique values among ${accessibilityFeatures.join(', ')}`,
        };
    }

    const entry = readEntry(raw.entry);
    if ('error' in entry) {
        return { ok: false, reason: entry.error };
    }

    const manifest: GameManifest = {
        id: id as string,
        name,
        version: version as string,
        minPlayers: minPlayers as number,
        maxPlayers: maxPlayers as number,
        durationMinutes: durationMinutes as number,
        controllerComponents: components,
        accessibilityFeatures: features,
        entry,
    };

    if (description !== undefined) {
        if (typeof description !== 'string' || description.length > maxDescriptionLength) {
            return {
                ok: false,
                reason: `description must be a string of at most ${maxDescriptionLength} characters`,
            };
        }
        manifest.description = description;
    }

    const { achievements, warnings } = readAchievements(raw.achievements);
    if (achievements) {
        manifest.achievements = achievements;
    }

    return warnings.length > 0 ? { ok: true, manifest, warnings } : { ok: true, manifest };
}
