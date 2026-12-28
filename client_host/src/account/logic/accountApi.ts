import { apiErrorMessages } from 'common/accounts';
import type { ApiErrorCode, AuthResponse, AvatarId, MeResponse } from 'common/accounts';
import type { GamesListResponse, GameSummary } from 'common/gameManifest';
import type { LeaderboardResponse } from 'common/leaderboard';
import type { AccountApi } from '../account.types';
import { AccountApiError } from './accountApiError';

export const networkErrorMessage = 'Cannot reach the server. Check your connection and try again.';
export const genericErrorMessage = 'Something went wrong. Please try again.';

function isApiErrorCode(value: unknown): value is ApiErrorCode {
    return typeof value === 'string' && Object.hasOwn(apiErrorMessages, value);
}

async function readJson(response: Response): Promise<unknown> {
    try {
        return await response.json();
    } catch {
        return null;
    }
}

async function toError(response: Response): Promise<AccountApiError> {
    const body = await readJson(response);
    if (typeof body === 'object' && body !== null) {
        const { error, message } = body as { error?: unknown; message?: unknown };
        if (isApiErrorCode(error)) {
            const text = typeof message === 'string' && message !== '' ? message : null;
            return new AccountApiError(response.status, error, text ?? apiErrorMessages[error]);
        }
    }

    return new AccountApiError(response.status, 'UNKNOWN_ERROR', genericErrorMessage);
}

export function createAccountApi(baseUrl: string, fetchFn: typeof fetch = fetch): AccountApi {
    async function request(
        method: string,
        path: string,
        options: { token?: string; body?: unknown } = {},
    ): Promise<Response> {
        const headers: Record<string, string> = {};
        const init: RequestInit = { method, headers };
        if (options.token !== undefined) {
            headers['Authorization'] = `Bearer ${options.token}`;
        }
        if (options.body !== undefined) {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(options.body);
        }

        let response: Response;
        try {
            response = await fetchFn(`${baseUrl}${path}`, init);
        } catch {
            throw new AccountApiError(0, 'NETWORK_ERROR', networkErrorMessage);
        }
        if (!response.ok) {
            throw await toError(response);
        }

        return response;
    }

    async function requestJson<T>(
        method: string,
        path: string,
        options: { token?: string; body?: unknown } = {},
    ): Promise<T> {
        const response = await request(method, path, options);
        const body = await readJson(response);
        if (body === null) {
            throw new AccountApiError(response.status, 'UNKNOWN_ERROR', genericErrorMessage);
        }

        return body as T;
    }

    const favoritePath = (gameId: string): string =>
        `/api/auth/me/favorites/${encodeURIComponent(gameId)}`;

    return {
        register: (nickname, password) =>
            requestJson<AuthResponse>('POST', '/api/auth/register', {
                body: { nickname, password },
            }),
        login: (nickname, password) =>
            requestJson<AuthResponse>('POST', '/api/auth/login', { body: { nickname, password } }),
        logout: async (token) => {
            await request('POST', '/api/auth/logout', { token });
        },
        me: (token) => requestJson<MeResponse>('GET', '/api/auth/me', { token }),
        setAvatar: (token, avatar: AvatarId | null) =>
            requestJson<MeResponse>('PATCH', '/api/auth/me', { token, body: { avatar } }),
        addFavorite: (token, gameId) =>
            requestJson<MeResponse>('PUT', favoritePath(gameId), { token }),
        removeFavorite: (token, gameId) =>
            requestJson<MeResponse>('DELETE', favoritePath(gameId), { token }),
        deleteAccount: async (token, password) => {
            await request('DELETE', '/api/auth/me', { token, body: { password } });
        },
        listGames: async (): Promise<GameSummary[]> =>
            (await requestJson<GamesListResponse>('GET', '/api/games')).games,
        leaderboard: (token, gameId) =>
            requestJson<LeaderboardResponse>(
                'GET',
                `/api/games/${encodeURIComponent(gameId)}/leaderboard`,
                { token },
            ),
    };
}
