import type { AvatarId } from '../accounts/index.js';
import type { leaderboardModes } from './leaderboard.js';

export type LeaderboardMode = (typeof leaderboardModes)[number];

export interface LeaderboardEntry {
    rank: number;
    nickname: string;
    avatar: AvatarId | null;
    played: number;
    wins: number;
    winRate: number | null;
    bestScore?: number;
    isMe: boolean;
}

export interface LeaderboardResponse {
    gameId: string;
    mode: LeaderboardMode;
    entries: LeaderboardEntry[];
    me: LeaderboardEntry | null;
}
