import type { AchievementDefinition } from '../achievements/index.js';
import type { AccessibilityFeature, ControllerComponent } from './gameManifest.js';

export interface GameEntry {
    screen: string;
}

export interface GameManifest {
    id: string;
    name: string;
    version: string;
    minPlayers: number;
    maxPlayers: number;
    durationMinutes: number;
    controllerComponents: ControllerComponent[];
    accessibilityFeatures: AccessibilityFeature[];
    entry: GameEntry;
    description?: string;
    achievements?: AchievementDefinition[];
}

export type GameInfo = GameManifest & { screenUrl: string };

export interface GameSummary {
    id: string;
    name: string;
    achievements?: AchievementDefinition[];
}

export interface GamesListResponse {
    games: GameSummary[];
}
