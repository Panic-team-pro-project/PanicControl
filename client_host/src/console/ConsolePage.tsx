import type { JSX } from 'react';
import { useEffect, useRef } from 'react';
import GameFrame from './components/GameFrame';
import ConsoleToolbar from './components/ConsoleToolbar';
import GameLibrary from './components/GameLibrary';
import RoomSetup from './components/RoomSetup';
import { useConsoleSession } from './hooks/useConsoleSession';
import WaitingRoom from './components/WaitingRoom';
import { useConsoleRoom, useDevTools } from '../devtools/devToolsContext';
import '../shared/styles/clientHost.css';

export default function Console(): JSX.Element {
    const session = useConsoleSession();
    const { connected, roomCode, players, running, error } = session;
    const pageTitleRef = useRef<HTMLHeadingElement>(null);
    const catalogueTitleRef = useRef<HTMLHeadingElement>(null);
    const wasRunningRef = useRef(false);
    const { logGameTraffic } = useDevTools();
    useConsoleRoom(roomCode);

    useEffect(() => {
        if (running) {
            wasRunningRef.current = true;
        } else if (wasRunningRef.current) {
            wasRunningRef.current = false;
            (catalogueTitleRef.current ?? pageTitleRef.current)?.focus();
        }
    }, [running]);

    const connectedCount = players.filter((player) => player.isConnected).length;

    function renderLobby(): JSX.Element {
        if (!roomCode) {
            return (
                <RoomSetup
                    titleRef={pageTitleRef}
                    busy={!connected || session.isReconnecting}
                    onCreateRoom={() => void session.createRoom()}
                />
            );
        }
        if (connectedCount === 0) {
            return (
                <WaitingRoom
                    titleRef={pageTitleRef}
                    roomCode={roomCode}
                    connectedCount={connectedCount}
                />
            );
        }

        return (
            <GameLibrary
                titleRef={pageTitleRef}
                catalogueTitleRef={catalogueTitleRef}
                games={session.games}
                selectedGameId={session.selectedGameId}
                catalogueFocus={session.catalogueFocus}
                onCatalogueCommand={session.onCatalogueCommand}
                connectedCount={connectedCount}
                stopNotice={session.stopNotice}
            />
        );
    }

    return (
        <div className="console-screen">
            <p className="sr-only" aria-live="polite">
                {session.announcement}
            </p>

            {running ? (
                <>
                    <GameFrame
                        sdk={running.sdk}
                        game={running.game}
                        getPlayers={() => session.playersRef.current}
                        onFailure={session.failGame}
                        onTraffic={logGameTraffic}
                    />
                    {!connected && (
                        <p className="game-frame-alert">
                            Connexion au serveur perdue. Reconnexion en cours...
                        </p>
                    )}
                </>
            ) : (
                <>
                    <ConsoleToolbar
                        roomCode={roomCode}
                        players={players}
                        connected={connected}
                        onFullscreenError={session.setError}
                    />
                    {renderLobby()}
                    {error && (
                        <div className="console-error" role="alert">
                            {error}
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
