import { useEffect, useState } from 'react';
import type { LeaderboardResponse } from 'common/leaderboard';
import { AccountApiError } from '../logic/accountApiError';
import { useAccount } from './useAccount';

interface LeaderboardState {
    data: LeaderboardResponse | null;
    error: string | null;
    loading: boolean;
}

export function useLeaderboard(gameId: string, enabled: boolean): LeaderboardState {
    const { status, token, api, forget } = useAccount();
    const [loaded, setLoaded] = useState<{
        gameId: string;
        response: LeaderboardResponse;
    } | null>(null);
    const [failed, setFailed] = useState<{ gameId: string; message: string } | null>(null);
    const data = loaded?.gameId === gameId ? loaded.response : null;
    const error = failed?.gameId === gameId ? failed.message : null;

    useEffect(() => {
        if (!enabled || status !== 'signedIn' || token === null) {
            return;
        }
        let ignore = false;
        api.leaderboard(token, gameId)
            .then((response) => {
                if (!ignore) {
                    setLoaded({ gameId, response });
                    setFailed(null);
                }
            })
            .catch((reason: unknown) => {
                if (ignore) {
                    return;
                }
                if (reason instanceof AccountApiError && reason.status === 401) {
                    forget('expired');

                    return;
                }
                setLoaded(null);
                setFailed({
                    gameId,
                    message: reason instanceof Error ? reason.message : 'Something went wrong.',
                });
            });

        return () => {
            ignore = true;
        };
    }, [enabled, status, token, api, gameId, forget]);

    return { data, error, loading: enabled && data === null && error === null };
}
