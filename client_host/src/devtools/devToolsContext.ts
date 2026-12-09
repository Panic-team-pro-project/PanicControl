import { createContext, useContext, useEffect } from 'react';
import type { ConsoleSDK, TrafficEntry } from 'sdk';
import type { LatencyState } from './latency/useLatencyMonitor';
import type { MessageLog } from './log/useMessageLog';
import type { VirtualControllers } from './simulator/useVirtualControllers';

export type ConsoleDevSource = Pick<
    ConsoleSDK,
    'onTraffic' | 'onUpdatePlayers' | 'measureLatency' | 'measureServerLatency'
>;

export interface LatencyView {
    players: { playerId: string; name: string }[];
    stats: LatencyState;
}

export interface DevTools {
    /** Developer mode is on */
    enabled: boolean;
    setEnabled: (on: boolean) => void;
    open: boolean;
    setOpen: (open: boolean) => void;
    consoleRoom: string | null;
    setConsoleRoom: (roomCode: string | null) => void;
    simulator: VirtualControllers;
    latency: LatencyView;
    /**
     * Logs the messages of the console page's SDK while developer mode is on.
     * Returns the function to call when the page drops this SDK.
     */
    registerConsole: (sdk: ConsoleDevSource) => () => void;
    logGameTraffic: (entry: TrafficEntry) => void;
}

export const DevToolsContext = createContext<DevTools | null>(null);

export function useDevTools(): DevTools {
    const devTools = useContext(DevToolsContext);
    if (!devTools) {
        throw new Error('useDevTools must be used inside <DevToolsProvider>');
    }
    return devTools;
}

export const MessageLogContext = createContext<Omit<MessageLog, 'record'> | null>(null);

export function useMessageLogView(): Omit<MessageLog, 'record'> {
    const log = useContext(MessageLogContext);
    if (!log) {
        throw new Error('useMessageLogView must be used inside <DevToolsProvider>');
    }
    return log;
}

export function useConsoleRoom(roomCode: string | null): void {
    const { setConsoleRoom } = useDevTools();

    useEffect(() => {
        setConsoleRoom(roomCode || null);
        return () => setConsoleRoom(null);
    }, [roomCode, setConsoleRoom]);
}
