import type { AccountErrorCode } from './accounts.js';

export interface AccountUser {
    id: string;
    nickname: string;
}

export interface AuthResponse {
    token: string;
    expiresAt: string;
    user: AccountUser;
}

export interface MeResponse {
    user: AccountUser & { createdAt: string };
}

export interface AccountErrorBody {
    error: AccountErrorCode;
    message: string;
}
