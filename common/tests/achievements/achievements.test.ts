import { describe, expect, it } from 'vitest';
import { parseUnlockAchievementPayload } from '../../achievements/achievements.js';

describe('parseUnlockAchievementPayload', () => {
    it('returns a valid payload', () => {
        expect(
            parseUnlockAchievementPayload({ playerId: 'abc', achievementId: 'first-win' }),
        ).toEqual({
            playerId: 'abc',
            achievementId: 'first-win',
        });
    });

    it.each([
        ['null', null],
        ['a string', 'x'],
        ['an array', []],
        ['a missing achievementId', { playerId: 'a' }],
        ['a missing playerId', { achievementId: 'first-win' }],
        ['an empty playerId', { playerId: '', achievementId: 'first-win' }],
        ['an empty achievementId', { playerId: 'a', achievementId: '' }],
        ['a too long playerId', { playerId: 'a'.repeat(65), achievementId: 'first-win' }],
        ['a too long achievementId', { playerId: 'a', achievementId: 'a'.repeat(65) }],
        ['a numeric playerId', { playerId: 1, achievementId: 'first-win' }],
        ['a numeric achievementId', { playerId: 'a', achievementId: 2 }],
        ['an achievementId not in kebab-case', { playerId: 'a', achievementId: 'First_Win' }],
        ['an achievementId with a trailing dash', { playerId: 'a', achievementId: 'win-' }],
    ])('returns null for %s', (_label, input) => {
        expect(parseUnlockAchievementPayload(input)).toBeNull();
    });
});
