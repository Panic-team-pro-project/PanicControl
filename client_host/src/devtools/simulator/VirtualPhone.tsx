import type { JSX } from 'react';
import { useDevTools } from '../devToolsContext';
import ReceivedMessages from './ReceivedMessages';
import { phaseLabels } from './virtualControllers';
import type { VirtualController } from './simulator.types';
import VirtualGameControls from './VirtualGameControls';

// One virtual controller's box in the simulator
export default function VirtualPhone({
    controller,
}: {
    controller: VirtualController;
}): JSX.Element {
    const { simulator } = useDevTools();
    const { id, name, roomCode, phase, connected, isHost, consoleOnline, error, playerId, sdk } =
        controller;
    const online = phase === 'joined' && connected;

    return (
        <li className={`devtools-phone devtools-phase-${phase}`} aria-label={`Manette ${name}`}>
            <div className="devtools-phone-header">
                <strong>{name}</strong>
                {isHost && <span className="devtools-host">👑 Hôte</span>}
                <span className={`devtools-status ${online ? 'devtools-online' : ''}`}>
                    {phaseLabels[phase]}
                </span>
            </div>

            <p className="devtools-note">
                Salon <strong>{roomCode}</strong>
            </p>

            {online && !consoleOnline && (
                <p className="devtools-note">La console est déconnectée.</p>
            )}

            {error && (
                <p className="devtools-error" role="alert">
                    {error}
                </p>
            )}

            {online && sdk && <VirtualGameControls sdk={sdk} id={id} />}

            <ReceivedMessages id={id} />

            <div className="devtools-phone-actions">
                {phase === 'joined' && (
                    <button
                        type="button"
                        className="devtools-secondary"
                        onClick={() => simulator.dropConnection(id)}
                    >
                        Couper la connexion
                    </button>
                )}
                {phase === 'offline' && playerId && (
                    <button type="button" onClick={() => simulator.reconnect(id)}>
                        Reconnecter
                    </button>
                )}
                <button
                    type="button"
                    className="devtools-secondary"
                    aria-label={`Retirer ${name}`}
                    onClick={() => simulator.remove(id)}
                >
                    Retirer
                </button>
            </div>
        </li>
    );
}
