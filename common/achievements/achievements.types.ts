export interface AchievementDefinition {
    id: string;
    name: string;
    description: string;
}

export interface UnlockAchievementPayload {
    playerId: string;
    achievementId: string;
}

export interface UnlockedAchievement {
    gameId: string;
    achievementId: string;
    /** ISO 8601 date. */
    unlockedAt: string;
}
