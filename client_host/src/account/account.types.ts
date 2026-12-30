import type { ApiErrorCode, AuthResponse, AvatarId, MeResponse } from 'common/accounts';
import type { GameSummary } from 'common/gameManifest';
import type { LeaderboardResponse } from 'common/leaderboard';

export interface AccountSession {
    token: string;
    expiresAt: string;
}

export type AccountErrorCode = ApiErrorCode | 'NETWORK_ERROR' | 'UNKNOWN_ERROR';

export type AccountUser = MeResponse['user'];

export type AccountStatus = 'loading' | 'guest' | 'signedIn';

export interface AccountApi {
    register: (nickname: string, password: string) => Promise<AuthResponse>;
    login: (nickname: string, password: string) => Promise<AuthResponse>;
    logout: (token: string) => Promise<void>;
    me: (token: string) => Promise<MeResponse>;
    setAvatar: (token: string, avatar: AvatarId | null) => Promise<MeResponse>;
    addFavorite: (token: string, gameId: string) => Promise<MeResponse>;
    removeFavorite: (token: string, gameId: string) => Promise<MeResponse>;
    deleteAccount: (token: string, password: string) => Promise<void>;
    listGames: () => Promise<GameSummary[]>;
    leaderboard: (token: string, gameId: string) => Promise<LeaderboardResponse>;
}

export interface AccountContextValue {
    status: AccountStatus;
    user: AccountUser | null;
    token: string | null;
    sessionExpired: boolean;
    clearSessionExpired: () => void;
    api: AccountApi;
    signIn: (auth: AuthResponse) => void;
    signOut: () => Promise<void>;
    updateUser: (me: MeResponse) => void;
    forget: (reason?: 'expired') => void;
}

export interface StatsSummary {
    played: number;
    wins: number;
    winRate: number | null;
    mostPlayedGameId: string | null;
}

export interface AchievementItem {
    id: string;
    name: string;
    description: string;
    unlockedAt: string;
}

export interface AchievementGroup {
    gameId: string;
    gameName: string;
    unlockedCount: number;
    total: number;
    items: AchievementItem[];
}
