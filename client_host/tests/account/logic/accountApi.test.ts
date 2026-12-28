import { describe, expect, it, vi } from 'vitest';
import { createAccountApi, networkErrorMessage } from '../../../src/account/logic/accountApi';
import { AccountApiError } from '../../../src/account/logic/accountApiError';

const base = 'http://server';
const me = { user: { id: '1', nickname: 'Ann', createdAt: 'x', avatar: null, favoriteGames: [] } };

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), { status });
}

function setup(response: Response | Error) {
    const fetchFn = vi.fn(() =>
        response instanceof Error ? Promise.reject(response) : Promise.resolve(response),
    );
    return { fetchFn, api: createAccountApi(base, fetchFn as unknown as typeof fetch) };
}

function lastCall(fetchFn: ReturnType<typeof setup>['fetchFn']): [string, RequestInit] {
    const call = (fetchFn.mock.calls as unknown[][])[0] as [string, RequestInit];
    return call;
}

describe('account api', () => {
    it('registers with a JSON body and parses the response', async () => {
        const auth = { token: 't', expiresAt: 'e', user: { id: '1', nickname: 'Ann' } };
        const { fetchFn, api } = setup(jsonResponse(201, auth));
        await expect(api.register('Ann', 'secret123')).resolves.toEqual(auth);
        const [url, init] = lastCall(fetchFn);
        expect(url).toBe(`${base}/api/auth/register`);
        expect(init.method).toBe('POST');
        expect(JSON.parse(init.body as string)).toEqual({ nickname: 'Ann', password: 'secret123' });
    });

    it('logs in on the login route', async () => {
        const { fetchFn, api } = setup(jsonResponse(200, { token: 't' }));
        await api.login('Ann', 'pw');
        expect(lastCall(fetchFn)[0]).toBe(`${base}/api/auth/login`);
    });

    it('sends the bearer token and the avatar', async () => {
        const { fetchFn, api } = setup(jsonResponse(200, me));
        await expect(api.setAvatar('tok', 'avatar-02')).resolves.toEqual(me);
        const [url, init] = lastCall(fetchFn);
        expect(url).toBe(`${base}/api/auth/me`);
        expect(init.method).toBe('PATCH');
        expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok');
        expect(JSON.parse(init.body as string)).toEqual({ avatar: 'avatar-02' });
    });

    it('encodes the game id for favourites', async () => {
        const { fetchFn, api } = setup(jsonResponse(200, me));
        await api.addFavorite('tok', 'a/b c');
        const [url, init] = lastCall(fetchFn);
        expect(url).toBe(`${base}/api/auth/me/favorites/a%2Fb%20c`);
        expect(init.method).toBe('PUT');
    });

    it('removes a favourite with DELETE', async () => {
        const { fetchFn, api } = setup(jsonResponse(200, me));
        await api.removeFavorite('tok', 'game');
        expect(lastCall(fetchFn)[1].method).toBe('DELETE');
    });

    it('deletes the account with the password and accepts 204', async () => {
        const { fetchFn, api } = setup(new Response(null, { status: 204 }));
        await expect(api.deleteAccount('tok', 'pw')).resolves.toBeUndefined();
        const [url, init] = lastCall(fetchFn);
        expect(url).toBe(`${base}/api/auth/me`);
        expect(init.method).toBe('DELETE');
        expect(JSON.parse(init.body as string)).toEqual({ password: 'pw' });
    });

    it('logs out on 204 and lists games', async () => {
        await expect(setup(new Response(null, { status: 204 })).api.logout('t')).resolves.toBe(
            undefined,
        );
        const { api } = setup(jsonResponse(200, { games: [{ id: 'g', name: 'G' }] }));
        await expect(api.listGames()).resolves.toEqual([{ id: 'g', name: 'G' }]);
    });

    it('fetches the leaderboard of a game with the bearer token', async () => {
        const body = { gameId: 'a b', mode: 'score', entries: [], me: null };
        const { fetchFn, api } = setup(jsonResponse(200, body));
        await expect(api.leaderboard('tok', 'a b')).resolves.toEqual(body);
        const [url, init] = lastCall(fetchFn);
        expect(url).toBe(`${base}/api/games/a%20b/leaderboard`);
        expect(init.method).toBe('GET');
        expect((init.headers as Record<string, string>)['Authorization']).toBe('Bearer tok');
    });

    it('turns an error body into an AccountApiError', async () => {
        const { api } = setup(jsonResponse(409, { error: 'NICKNAME_TAKEN', message: 'Pris.' }));
        const error = await api.register('Ann', 'pw').catch((e: unknown) => e);
        expect(error).toBeInstanceOf(AccountApiError);
        expect(error).toMatchObject({ status: 409, code: 'NICKNAME_TAKEN', message: 'Pris.' });
    });

    it('does not treat an inherited property name as a known error code', async () => {
        const { api } = setup(jsonResponse(400, { error: 'constructor', message: '' }));
        const error = (await api.me('t').catch((e: unknown) => e)) as AccountApiError;
        expect(error).toBeInstanceOf(AccountApiError);
        expect(error.code).toBe('UNKNOWN_ERROR');
        expect(typeof error.message).toBe('string');
        expect(error.message).not.toBe('');
    });

    it('reports a network failure in English', async () => {
        const { api } = setup(new TypeError('failed'));
        const error = await api.me('t').catch((e: unknown) => e);
        expect(error).toMatchObject({ code: 'NETWORK_ERROR', message: networkErrorMessage });
    });

    it('gives a readable message for a non-JSON error body', async () => {
        const { api } = setup(new Response('<html>Bad gateway</html>', { status: 502 }));
        const error = (await api.me('t').catch((e: unknown) => e)) as AccountApiError;
        expect(error.status).toBe(502);
        expect(error.message).not.toBe('');
        expect(error.message).not.toContain('[object');
    });
});
