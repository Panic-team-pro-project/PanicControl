import { useCallback, useState } from 'react';
import type { ConsoleSDK, GameInfo, GameStopReason } from 'sdk';
import { gameStopMessage, isGameFailure } from '../../shared/logic/gameStopMessages';
import type { GameRun, RunningGame } from '../console.types';

export function useGameRun(): GameRun {
    const [running, setRunning] = useState<RunningGame | null>(null);
    const [announcement, setAnnouncement] = useState('');
    const [stopNotice, setStopNotice] = useState<string | null>(null);

    const start = useCallback((sdk: ConsoleSDK, game: GameInfo): void => {
        setRunning({ sdk, game });
        setStopNotice(null);
        setAnnouncement(`Partie lancée : ${game.name}`);
    }, []);

    const stop = useCallback((reason: GameStopReason): void => {
        const message = gameStopMessage(reason);
        setRunning(null);
        setAnnouncement(message);
        setStopNotice(isGameFailure(reason) ? message : null);
    }, []);

    const clear = useCallback((): void => setRunning(null), []);

    return { running, announcement, stopNotice, announce: setAnnouncement, start, stop, clear };
}
