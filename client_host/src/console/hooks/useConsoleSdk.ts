import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { ConsoleSDK } from 'sdk';
import { sdkDebug, serverUrl } from '../../config';
import { useDevTools } from '../../devtools/devToolsContext';
import { errorMessage } from '../../shared/logic/errorMessage';
import { loadRoomCode } from '../../shared/logic/savedSession';
import type { CatalogueSetters, GameRun, RoomState } from '../console.types';
import { listenToConsole } from '../logic/consoleEvents';

export function useConsoleSdk(
    room: RoomState,
    run: GameRun,
    catalogue: CatalogueSetters,
): RefObject<ConsoleSDK | null> {
    const sdkRef = useRef<ConsoleSDK | null>(null);
    const { registerConsole } = useDevTools();
    const { setPlayers, setError, enterRoom, leaveRoom } = room;
    const { announce, start, stop, clear } = run;
    const { setConnected, setGames, setSelectedGameId, setCatalogueFocus, setIsReconnecting } =
        catalogue;

    useEffect(() => {
        const sdk = new ConsoleSDK({ serverUrl, debug: sdkDebug });
        sdkRef.current = sdk;
        const unregisterConsole = registerConsole(sdk);

        async function reconnect(code: string): Promise<void> {
            setIsReconnecting(true);
            try {
                enterRoom(await sdk.reconnectToRoom(code));
            } catch (err) {
                leaveRoom(errorMessage(err, 'Impossible de se reconnecter au salon.'));
            } finally {
                setIsReconnecting(false);
            }
        }

        listenToConsole(sdk, {
            onConnected() {
                setError('');
                const savedRoomCode = loadRoomCode();
                if (savedRoomCode) {
                    void reconnect(savedRoomCode);
                }
            },
            setConnected,
            announce,
            setPlayers,
            setGames,
            setSelectedGameId,
            setCatalogueFocus,
            gameStarted: (game) => start(sdk, game),
            gameStopped: stop,
            roomClosed(message) {
                clear();
                leaveRoom(`Salon fermé : ${message}`);
            },
        });

        return () => {
            unregisterConsole();
            sdk.disconnect();
            sdkRef.current = null;
        };
    }, [
        registerConsole,
        setPlayers,
        setError,
        enterRoom,
        leaveRoom,
        announce,
        start,
        stop,
        clear,
        setConnected,
        setGames,
        setSelectedGameId,
        setCatalogueFocus,
        setIsReconnecting,
    ]);

    return sdkRef;
}
