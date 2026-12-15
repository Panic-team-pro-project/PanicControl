import { useState } from 'react';
import type { GameManifest } from 'sdk';
import { errorMessage } from '../../shared/logic/errorMessage';
import type { GameFailureReason } from '../logic/gameWatchdog.types';
import { useLatest } from '../../shared/hooks/useLatest';
import type { ConsoleSession } from '../console.types';
import { useConsoleSdk } from './useConsoleSdk';
import { useGameRun } from './useGameRun';
import { useRoomState } from './useRoomState';

export function useConsoleSession(): ConsoleSession {
    const [connected, setConnected] = useState(false);
    const [games, setGames] = useState<GameManifest[]>([]);
    const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
    const [isReconnecting, setIsReconnecting] = useState(false);
    const room = useRoomState();
    const run = useGameRun();
    const playersRef = useLatest(room.players);
    const sdkRef = useConsoleSdk(room, run, {
        setConnected,
        setGames,
        setSelectedGameId,
        setIsReconnecting,
    });

    async function createRoom(): Promise<void> {
        if (!sdkRef.current) {
            room.setError("Le SDK n'est pas initialisé.");
            return;
        }

        try {
            room.setError('');
            room.enterRoom(await sdkRef.current.createRoom());
        } catch (err) {
            room.setError(errorMessage(err, 'Erreur lors de la création du salon.'));
        }
    }

    function failGame(reason: GameFailureReason): void {
        run.stop(reason);
        sdkRef.current?.stopGame(reason).catch((err: unknown) => {
            console.warn('[PanicControl] Arrêt du jeu refusé :', err);
        });
    }

    return {
        ...room,
        ...run,
        connected,
        playersRef,
        games,
        selectedGameId,
        isReconnecting,
        createRoom,
        failGame,
    };
}
