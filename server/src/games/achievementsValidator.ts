import {
    achievementIdPattern,
    maxAchievementDescriptionLength,
    maxAchievementIdLength,
    maxAchievementNameLength,
    maxAchievements,
    type AchievementDefinition,
} from 'common/achievements';
import { isPlainObject } from 'common/validation';

interface AchievementsReading {
    achievements: AchievementDefinition[] | undefined;
    warnings: string[];
}

function readText(value: unknown, maxLength: number): string | undefined {
    if (typeof value !== 'string') {
        return undefined;
    }

    const text = value.trim();

    return text.length > 0 && text.length <= maxLength ? text : undefined;
}

function readOne(entry: unknown): AchievementDefinition | string {
    if (!isPlainObject(entry)) {
        return 'must be an object';
    }

    const { id } = entry;
    if (
        typeof id !== 'string' ||
        id.length > maxAchievementIdLength ||
        !achievementIdPattern.test(id)
    ) {
        return 'invalid id (kebab-case, 64 characters max)';
    }

    const name = readText(entry.name, maxAchievementNameLength);
    if (name === undefined) {
        return `invalid name (1 to ${maxAchievementNameLength} characters)`;
    }

    const description = readText(entry.description, maxAchievementDescriptionLength);
    if (description === undefined) {
        return `invalid description (1 to ${maxAchievementDescriptionLength} characters)`;
    }

    return { id, name, description };
}

export function readAchievements(value: unknown): AchievementsReading {
    if (value === undefined) {
        return { achievements: undefined, warnings: [] };
    }
    if (!Array.isArray(value)) {
        return { achievements: undefined, warnings: ['achievements must be a list'] };
    }

    const kept: AchievementDefinition[] = [];
    const warnings: string[] = [];
    let overflow = false;
    value.forEach((entry: unknown, index) => {
        const read = readOne(entry);
        if (typeof read === 'string') {
            warnings.push(`entry ${index}: ${read}`);
        } else if (kept.some((other) => other.id === read.id)) {
            warnings.push(`entry ${index}: duplicate id "${read.id}"`);
        } else if (kept.length >= maxAchievements) {
            overflow = true;
        } else {
            kept.push(read);
        }
    });
    if (overflow) {
        warnings.push(`more than ${maxAchievements} achievements, the rest are ignored`);
    }

    return { achievements: kept.length > 0 ? kept : undefined, warnings };
}
