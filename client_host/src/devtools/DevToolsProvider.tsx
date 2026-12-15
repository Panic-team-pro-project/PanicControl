import type { JSX } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { TrafficEntry } from 'sdk';
import { useLocation } from 'react-router-dom';
import './devtools.css';
import DevOverlay from './overlay/DevOverlay';
import { DevToolsContext, MessageLogContext } from './devToolsContext';
import type { DevTools, LatencyView } from './devTools.types';
import DevLauncher from './DevLauncher';
import { useConsoleLink } from './useConsoleLink';
import { useDevShortcut } from './useDevShortcut';
import { readDevMode, storeDevMode, tabStorage } from './devMode';
import { gameSourceId, gameSourceName } from './log/logEntries';
import { useMessageLog } from './log/useMessageLog';
import { useLatencyMonitor } from './latency/useLatencyMonitor';
import { useVirtualControllers } from './simulator/useVirtualControllers';

export default function DevToolsProvider({ children }: { children: ReactNode }): JSX.Element {
    const { search } = useLocation();
    const [enabled, setEnabledState] = useState(() => readDevMode(search, tabStorage()));
    const [open, setOpen] = useState(false);
    const [consoleRoom, setConsoleRoom] = useState<string | null>(null);
    const [seenSearch, setSeenSearch] = useState(search);
    const { record, ...log } = useMessageLog();
    const simulator = useVirtualControllers(record);
    const { consoleSdk, connectedPlayers, registerConsole } = useConsoleLink(enabled, record);

    // Option to turn on developer mode
    if (search !== seenSearch) {
        setSeenSearch(search);
        if (new URLSearchParams(search).has('debug')) setEnabledState(true);
    }

    useEffect(() => {
        storeDevMode(tabStorage(), enabled);
    }, [enabled]);

    const { removeAll } = simulator;
    const setEnabled = useCallback(
        (on: boolean) => {
            setEnabledState(on);
            if (!on) {
                setOpen(false);
                removeAll();
            }
        },
        [removeAll],
    );

    const logGameTraffic = useCallback(
        (entry: TrafficEntry) => {
            if (enabled) {
                record(gameSourceId, gameSourceName, entry);
            }
        },
        [enabled, record],
    );

    const playerIds = useMemo(() => connectedPlayers.map((p) => p.playerId), [connectedPlayers]);
    const stats = useLatencyMonitor(enabled ? consoleSdk : null, playerIds, open);
    const latency = useMemo<LatencyView>(
        () => ({ players: connectedPlayers, stats }),
        [connectedPlayers, stats],
    );

    const { entries, pause, setPaused, clear } = log;
    const logView = useMemo(
        () => ({ entries, pause, setPaused, clear }),
        [entries, pause, setPaused, clear],
    );

    useDevShortcut(enabled, setEnabled);

    const value = useMemo<DevTools>(
        () => ({
            enabled,
            setEnabled,
            open,
            setOpen,
            consoleRoom,
            setConsoleRoom,
            simulator,
            latency,
            registerConsole,
            logGameTraffic,
        }),
        [
            enabled,
            setEnabled,
            open,
            consoleRoom,
            simulator,
            latency,
            registerConsole,
            logGameTraffic,
        ],
    );

    return (
        <DevToolsContext.Provider value={value}>
            {children}
            {enabled && (
                <MessageLogContext.Provider value={logView}>
                    <div className="devtools">
                        <DevLauncher
                            open={open}
                            controllerCount={simulator.controllers.length}
                            onOpen={() => setOpen(true)}
                        />
                        <DevOverlay />
                    </div>
                </MessageLogContext.Provider>
            )}
        </DevToolsContext.Provider>
    );
}
