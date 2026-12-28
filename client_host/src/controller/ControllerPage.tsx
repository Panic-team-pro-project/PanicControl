import type { JSX, SubmitEvent } from 'react';
import { useState } from 'react';
import { ControllerHeader } from './components/ControllerHeader';
import { JoinRoomForm } from './components/JoinRoomForm';
import { RoomBanner } from './components/RoomBanner';
import ControllerControls from './components/ControllerControls';
import { useAccount } from '../account/hooks/useAccount';
import { joinIdentity } from './logic/joinIdentity';
import { useControllerSession } from './hooks/useControllerSession';
import { useTouchProtection } from './hooks/useTouchProtection';
import './styles/controllerLayout.css';
import './styles/mobileRestrictions.css';
import './styles/controllerRemote.css';

export default function Controller(): JSX.Element {
    useTouchProtection();
    const account = useAccount();
    const [playAsGuest, setPlayAsGuest] = useState(false);
    const identity = joinIdentity({
        status: account.status,
        nickname: account.user?.nickname ?? null,
        avatar: account.user?.avatar ?? null,
        token: account.token,
        playAsGuest,
    });
    const { connected, joinedSdk, error, feedback, joining, join } = useControllerSession(identity);
    const [roomCode, setRoomCode] = useState(
        () => new URLSearchParams(window.location.search).get('roomCode')?.toUpperCase() ?? '',
    );
    const [playerName, setPlayerName] = useState('');
    const [displayName, setDisplayName] = useState('');

    async function handleJoin(event: SubmitEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        const code = roomCode.trim().toUpperCase();
        const name = identity.lockedName ?? playerName.trim();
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
                    identity={identity}
                    signedIn={account.status === 'signedIn'}
                    onPlayAsGuestChange={setPlayAsGuest}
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
