import type { JSX } from 'react';
import { Link } from 'react-router-dom';
import type { JoinIdentity } from '../controller.types';
import { JoinIdentityBar } from './JoinIdentityBar';

interface JoinRoomFormProps {
    roomCode: string;
    playerName: string;
    error: string;
    joining: boolean;
    connected: boolean;
    identity: JoinIdentity;
    signedIn: boolean;
    onPlayAsGuestChange: (value: boolean) => void;
    onRoomCodeChange: (value: string) => void;
    onPlayerNameChange: (value: string) => void;
    onSubmit: (event: React.SubmitEvent<HTMLFormElement>) => Promise<void>;
}

export function JoinRoomForm({
    roomCode,
    playerName,
    error,
    joining,
    connected,
    identity,
    signedIn,
    onPlayAsGuestChange,
    onRoomCodeChange,
    onPlayerNameChange,
    onSubmit,
}: JoinRoomFormProps): JSX.Element {
    function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
        event.preventDefault();
        onSubmit(event);
    }

    const locked = identity.lockedName !== null;
    const loginTarget = `/login?returnTo=${encodeURIComponent(
        `/controller${roomCode ? `?roomCode=${encodeURIComponent(roomCode)}` : ''}`,
    )}`;

    return (
        <section className="card">
            <p className="eyebrow">Bienvenue joueur</p>

            <h2>Rejoins la partie</h2>

            <p className="description">
                Entre le code affiché sur l'écran de la console pour connecter ta manette.
            </p>

            <JoinIdentityBar
                identity={identity}
                signedIn={signedIn}
                disabled={joining}
                onPlayAsGuestChange={onPlayAsGuestChange}
            />

            <form onSubmit={handleSubmit}>
                <label htmlFor="room-code">Code du salon</label>

                <input
                    id="room-code"
                    type="text"
                    placeholder="ABCD"
                    maxLength={8}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    required
                    value={roomCode}
                    onChange={(e) => onRoomCodeChange(e.target.value.toUpperCase())}
                />

                <label htmlFor="player-name">Ton pseudo</label>

                <input
                    id="player-name"
                    type="text"
                    placeholder="Ex. Luigi"
                    maxLength={15}
                    autoComplete="nickname"
                    required
                    readOnly={locked}
                    aria-describedby={locked ? 'join-identity-text' : undefined}
                    value={identity.lockedName ?? playerName}
                    onChange={(e) => onPlayerNameChange(e.target.value)}
                />

                {!signedIn && identity.mode !== 'pending' && (
                    <Link className="join-identity-link" to={loginTarget}>
                        Se connecter pour utiliser mon compte
                    </Link>
                )}

                <button
                    className="primary-button"
                    type="submit"
                    disabled={joining || !connected || identity.mode === 'pending'}
                >
                    {joining ? 'Connexion...' : 'Rejoindre la partie →'}
                </button>

                {error && (
                    <div className="error" role="alert">
                        {error}
                    </div>
                )}
            </form>
        </section>
    );
}
