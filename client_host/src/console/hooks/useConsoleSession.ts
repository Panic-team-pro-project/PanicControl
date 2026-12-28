import { useCallback, useState } from 'react';
import type { CatalogueCommandEvent, CatalogueFocus, GameManifest } from 'sdk';
import { errorMessage } from '../../shared/logic/errorMessage';
import type { GameFailureReason } from '../logic/gameWatchdog.types';
import { useLatest } from '../../shared/hooks/useLatest';
import type { ConsoleSession } from '../console.types';
import { useConsoleAccountSync } from './useConsoleAccountSync';
import { useConsoleSdk } from './useConsoleSdk';
import { useGameRun } from './useGameRun';
import { useRoomState } from './useRoomState';

export function useConsoleSession(): ConsoleSession {
    const [connected, setConnected] = useState(false);
    const [games, setGames] = useState<GameManifest[]>([]);
    const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
    const [catalogueFocus, setCatalogueFocus] = useState<CatalogueFocus>('game');
    const [isReconnecting, setIsReconnecting] = useState(false);
    const room = useRoomState();
    const run = useGameRun();
    const playersRef = useLatest(room.players);
    const sdkRef = useConsoleSdk(room, run, {
        setConnected,
        setGames,
        setSelectedGameId,
        setCatalogueFocus,
        setIsReconnecting,
    });
    useConsoleAccountSync(sdkRef, room.roomCode);
    const onCatalogueCommand = useCallback(
        (callback: (event: CatalogueCommandEvent) => void) =>
            sdkRef.current?.onCatalogueCommand(callback) ?? (() => undefined),
        [sdkRef],
    );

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
        catalogueFocus,
        onCatalogueCommand,
        isReconnecting,
        createRoom,
        failGame,
    };
}
