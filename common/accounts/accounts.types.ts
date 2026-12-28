import type { UnlockedAchievement } from '../achievements/index.js';
import type { ApiErrorCode, avatarIds } from './accounts.js';

export type AvatarId = (typeof avatarIds)[number];

export interface AccountUser {
    id: string;
    nickname: string;
}

export interface AuthResponse {
    token: string;
    expiresAt: string;
    user: AccountUser;
}

export interface HistoryEntry {
    gameId: string;
    endedAt: string;
    won: boolean;
    score?: number;
}

export interface GameStats {
    gameId: string;
    played: number;
    wins: number;
    bestScore?: number;
    lastPlayedAt: string;
}

export interface MeResponse {
    user: AccountUser & {
        createdAt: string;
        avatar: AvatarId | null;
        favoriteGames: string[];
        history: HistoryEntry[];
        stats: GameStats[];
        achievements: UnlockedAchievement[];
    };
}

export interface UpdateProfileBody {
    avatar: AvatarId | null;
}

export interface DeleteAccountBody {
    password: string;
}

export interface ApiErrorBody {
    error: ApiErrorCode;
    message: string;
}
