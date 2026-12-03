import { useEffect, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import '../css/controller_test_style.css';
import '../css/controllerMobileRestrictions.css';
import { ControllerSDK } from 'sdk';
import { SDK_DEBUG, SERVER_URL } from '../config';
import ControllerControls from '../controller/ControllerControls';
import { PLAYER_ALREADY_CONNECTED } from '../controller/controllerUi';
import '../css/controller_remote.css';

import { useTouchProtection } from '../hooks/useTouchProtection';

import { JoinRoomForm } from '../components/controller/JoinRoomForm';
import { RoomBanner } from '../components/controller/RoomBanner';
import { WaitingScreen } from '../components/controller/WaitingScreen';
import { ControllerHeader } from '../components/controller/ControllerHeader';

export default function Controller() {
    useTouchProtection();
    const sdkRef = useRef<ControllerSDK | null>(null);

    const [connected, setConnected] = useState(false);
    const [joinedSdk, setJoinedSdk] = useState<ControllerSDK | null>(null);
    // Prefill room code from QR code URL
    const [roomCode, setRoomCode] = useState(
        () => new URLSearchParams(window.location.search).get('roomCode')?.toUpperCase() ?? '',
    );
    const [playerName, setPlayerName] = useState('');
    const [displayName, setDisplayName] = useState('');
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('En attente de connexion...');
    const [joining, setJoining] = useState(false);

    // const gameInfo = {
    //     name: 'EpiAirConsole',
    //     description: 'Appuie sur le bouton pour dire bonjour.',
    // };

    // function handleAction() {
    //     sdkRef.current?.sendAction(playerName, 'Le joueur a appuyé sur ACTION !');
    // }

    const hostStarted = false;

    useEffect(() => {
        const sdk = new ControllerSDK({ serverUrl: SERVER_URL, debug: SDK_DEBUG });
        sdkRef.current = sdk;

        sdk.onConnect(() => {
            setConnected(true);
            setFeedback('Connecté au serveur !');
        });

        sdk.onDisconnect((reason) => {
            setConnected(false);
            setFeedback(`Connexion perdue (${reason}). Reconnexion...`);
        });

        sdk.onPromoteToHost(() => {
            setFeedback("Tu es maintenant l'hôte du salon !");
        });

        sdk.onConsoleDisconnected((message) => {
            setFeedback(`La console s'est déconnecté. Reconnexion... (${message})`);
        });

        sdk.onConsoleReconnected((message) => {
            setFeedback(`La console est de retour ! (${message})`);
        });

        return () => {
            sdk.disconnect();
            sdkRef.current = null;
        };
    }, []);

    async function handleJoin(event: SubmitEvent<HTMLFormElement>) {
        event.preventDefault();

        const code = roomCode.trim().toUpperCase();
        const name = playerName.trim();

        setError('');

        if (!code || !name) {
            setError('Remplis le code du salon et ton pseudo.');
            return;
        }

        if (!sdkRef.current) {
            setError("Le SDK n'est pas initialisé.");
            return;
        }

        setJoining(true);

        const savedPlayerId = localStorage.getItem('player_id');

        try {
            const assignedPlayerId = savedPlayerId
                ? await sdkRef.current.reconnectToRoom(code, name, savedPlayerId)
                : await sdkRef.current.joinRoom(code, name);

            localStorage.setItem('player_id', assignedPlayerId);
            setJoinedSdk(sdkRef.current);
            setJoining(false);
            setRoomCode(code);
            setDisplayName(name);
            setFeedback('Manette prête !');
        } catch (err) {
            setJoining(false);

            if (err instanceof Error && err.message === PLAYER_ALREADY_CONNECTED) {
                setError('Ta place est encore active. Réessaie dans quelques secondes.');
                return;
            }

            if (savedPlayerId) {
                localStorage.removeItem('player_id');
            }

            setError((err instanceof Error && err.message) || 'Impossible de rejoindre le salon.');
        }
    }
    return (
        <main className="controller-page">
            <ControllerHeader connected={connected} />

            {!joinedSdk ? (
                <JoinRoomForm
                    roomCode={roomCode}
                    playerName={playerName}
                    error={error}
                    joining={joining}
                    connected={connected}
                    onRoomCodeChange={setRoomCode}
                    onPlayerNameChange={setPlayerName}
                    onSubmit={handleJoin}
                />
            ) : !hostStarted ? (
                <WaitingScreen
                    roomCode={roomCode}
                    displayName={displayName}
                    connected={connected}
                />
            ) : (
                <section className="remote-screen">
                    <RoomBanner roomCode={roomCode} displayName={displayName} />

                    <div className="controller-panel">
                        <ControllerControls sdk={joinedSdk} />

                        <p aria-live="polite">
                            {!connected ? 'Connexion perdue. Reconnexion...' : feedback}
                        </p>

                        {error && (
                            <div className="error" role="alert">
                                {error}
                            </div>
                        )}
                    </div>

                    <div className="remote-controller">
                        <div className="dpad">
                            <button
                                className="remote-button direction up"
                                // onClick={() => handleCommand('up')}
                                disabled={!connected}
                                aria-label="Move up"
                            >
                                ▲
                            </button>

                            <button
                                className="remote-button direction left"
                                // onClick={() => handleCommand('left')}
                                disabled={!connected}
                                aria-label="Move left"
                            >
                                ◀
                            </button>

                            <button
                                className="remote-button confirm"
                                // onClick={() => handleCommand('confirm')}
                                disabled={!connected}
                                aria-label="Confirm selection"
                            >
                                OK
                            </button>

                            <button
                                className="remote-button direction right"
                                // onClick={() => handleCommand('right')}
                                disabled={!connected}
                                aria-label="Move right"
                            >
                                ▶
                            </button>

                            <button
                                className="remote-button direction down"
                                // onClick={() => handleCommand('down')}
                                disabled={!connected}
                                aria-label="Move down"
                            >
                                ▼
                            </button>
                        </div>
                    </div>

                    <div className="remote-feedback" aria-live="polite">
                        <span className={`remote-status ${connected ? 'online' : ''}`} />
                        {connected
                            ? feedback || 'Controller connected'
                            : 'Connection lost. Reconnecting...'}
                    </div>

                    {error && (
                        <div className="error" role="alert">
                            {error}
                        </div>
                    )}

                    <footer className="remote-footer">CONNECTED AS {displayName}</footer>
                </section>
            )}
        </main>
    );
}
