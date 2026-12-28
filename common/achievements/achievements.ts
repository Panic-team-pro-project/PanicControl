import { isNonEmptyString, isPlainObject } from '../validation/index.js';
import type { UnlockAchievementPayload } from './achievements.types.js';

export const achievementIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const maxAchievementIdLength = 64;
export const maxAchievementNameLength = 60;
export const maxAchievementDescriptionLength = 200;
export const maxAchievements = 50;

const maxPlayerIdLength = 64;

export function parseUnlockAchievementPayload(input: unknown): UnlockAchievementPayload | null {
    if (!isPlainObject(input)) {
        return null;
    }

    const { playerId, achievementId } = input;
    if (
        !isNonEmptyString(playerId) ||
        playerId.length > maxPlayerIdLength ||
        !isNonEmptyString(achievementId) ||
        achievementId.length > maxAchievementIdLength ||
        !achievementIdPattern.test(achievementId)
    ) {
        return null;
    }

    return { playerId, achievementId };
}
