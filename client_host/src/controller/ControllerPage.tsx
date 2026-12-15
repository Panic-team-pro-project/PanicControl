import type { JSX, SubmitEvent } from 'react';
import { useState } from 'react';
import { ControllerHeader } from './components/ControllerHeader';
import { JoinRoomForm } from './components/JoinRoomForm';
import { RoomBanner } from './components/RoomBanner';
import ControllerControls from './components/ControllerControls';
import { useControllerSession } from './hooks/useControllerSession';
import { useTouchProtection } from './hooks/useTouchProtection';
import './styles/controllerLayout.css';
import './styles/mobileRestrictions.css';
import './styles/controllerRemote.css';

export default function Controller(): JSX.Element {
    useTouchProtection();
    const { connected, joinedSdk, error, feedback, joining, join } = useControllerSession();
    const [roomCode, setRoomCode] = useState(
        () => new URLSearchParams(window.location.search).get('roomCode')?.toUpperCase() ?? '',
    );
    const [playerName, setPlayerName] = useState('');
    const [displayName, setDisplayName] = useState('');

    async function handleJoin(event: SubmitEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        const code = roomCode.trim().toUpperCase();
        const name = playerName.trim();
        if (await join(code, name)) {
            setRoomCode(code);
            setDisplayName(name);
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

                    <footer className="remote-footer">Connecté en tant que {displayName}</footer>
                </section>
            )}
        </main>
    );
}
