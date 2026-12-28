import { createContext, useContext, useEffect } from 'react';
import type { DevTools } from './devTools.types';
import type { MessageLog } from './log/log.types';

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
