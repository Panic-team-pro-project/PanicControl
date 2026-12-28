import { useCallback, useEffect, useState } from 'react';
import type { TrafficEntry } from 'sdk';
import type { ConsoleDevSource, ConsoleLink, LatencyView } from './devTools.types';

type Record = (sourceId: string, source: string, entry: TrafficEntry) => void;

export function useConsoleLink(enabled: boolean, record: Record): ConsoleLink {
    const [consoleSdk, setConsoleSdk] = useState<ConsoleDevSource | null>(null);
    const [connectedPlayers, setConnectedPlayers] = useState<LatencyView['players']>([]);

    const registerConsole = useCallback((sdk: ConsoleDevSource) => {
        setConsoleSdk(sdk);
        return () => setConsoleSdk((current) => (current === sdk ? null : current));
    }, []);

    useEffect(() => {
        if (!enabled || !consoleSdk) return;

        return consoleSdk.onTraffic((entry) => record('console', 'Console', entry));
    }, [enabled, consoleSdk, record]);

    useEffect(() => {
        if (!enabled || !consoleSdk) return;

        const stop = consoleSdk.onUpdatePlayers((players) =>
            setConnectedPlayers(
                players
                    .filter((p) => p.isConnected)
                    .map(({ playerId, name }) => ({ playerId, name })),
            ),
        );
        return () => {
            stop();
            setConnectedPlayers([]);
        };
    }, [enabled, consoleSdk]);

    return { consoleSdk, connectedPlayers, registerConsole };
}
