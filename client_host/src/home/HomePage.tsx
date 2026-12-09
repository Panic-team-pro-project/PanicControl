import type { JSX } from 'react';
import ConnectionStatus from '../shared/components/ConnectionStatus';
import HostLogo from '../shared/components/HostLogo';
import HomeFeatures from './components/HomeFeatures';
import ReconnectCard from './components/ReconnectCard';
import { useHomeRoom } from './hooks/useHomeRoom';
import '../shared/styles/clientHost.css';

export default function Home(): JSX.Element {
    const { connected, error, loading, savedRoomCode, createRoom, reconnect, forgetRoom } =
        useHomeRoom();
    const busy = !connected || loading;

    return (
        <main className="host-page">
            <nav className="host-nav">
                <HostLogo />
                <ConnectionStatus
                    connected={connected}
                    onlineLabel="SYSTEM ONLINE"
                    offlineLabel="CONNECTING"
                />
            </nav>

            <section className="host-hero">
                <div className="hero-tag">
                    <span /> YOUR GAMING HUB
                </div>

                <h1>
                    Your screen.
                    <br />
                    <span>Your games.</span>
                    <br />
                    Everyone plays.
                </h1>

                <p className="hero-description">
                    Turn your screen into a multiplayer gaming console. Connect your phones and play
                    together. No controllers needed.
                </p>

                <div className="hero-actions">
                    <button className="neon-button" onClick={createRoom} disabled={busy}>
                        {loading ? 'STARTING...' : 'CREATE A ROOM'}
                        <span>→</span>
                    </button>
                </div>

                {savedRoomCode && (
                    <ReconnectCard
                        roomCode={savedRoomCode}
                        disabled={busy}
                        onReconnect={reconnect}
                        onForget={forgetRoom}
                    />
                )}

                {error && <div className="host-error">{error}</div>}

                <HomeFeatures />
            </section>

            <footer className="host-footer">
                PANICCONTROL <span>•</span> MULTIPLAYER GAMING
            </footer>
        </main>
    );
}
