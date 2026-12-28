import type { ObjectId, Db } from 'mongodb';
import type { ApiErrorCode, AuthResponse, AvatarId } from 'common/accounts';

export interface UserDocument {
    _id: ObjectId;
    nickname: string;
    passwordHash: string;
    sessionVersion: number;
    avatar?: AvatarId | null;
    favoriteGames: string[];
    history: unknown[];
    stats: unknown[];
    achievements: string[];
    createdAt: Date;
    updatedAt: Date;
}

export interface AccountsOptions {
    getDb: () => Db | null;
    jwtSecret: string | null;
    bcryptCost: number;
    sessionTtlSeconds: number;
    rateLimit: { windowMs: number; limit: number };
    corsOrigin: string;
    now?: () => Date;
}

export interface Credentials {
    nickname: string;
    password: string;
}

export type CredentialsResult =
    { ok: true; credentials: Credentials } | { ok: false; code: ApiErrorCode };

export type AuthResult = { ok: true; response: AuthResponse } | { ok: false; code: ApiErrorCode };

export interface SessionClaims {
    sub: string;
    ver: number;
}

export type ProfilePayloadResult<T> = { ok: true; value: T } | { ok: false; code: ApiErrorCode };

export type AccountDeletionResult = { ok: true } | { ok: false; code: ApiErrorCode };

export interface Session {
    user: UserDocument;
    claims: SessionClaims;
}
