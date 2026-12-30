import type { JSX } from 'react';
import type { PlayerListInfo } from 'sdk';
import ConnectionStatus from '../../shared/components/ConnectionStatus';
import HostLogo from '../../shared/components/HostLogo';
import { avatarImageUrl } from '../../account/logic/avatars';
import { useFullscreen } from '../../shared/logic/fullscreen';

interface ConsoleToolbarProps {
    roomCode: string;
    players: PlayerListInfo[];
    connected: boolean;
    onFullscreenError: (message: string) => void;
}

export default function ConsoleToolbar({
    roomCode,
    players,
    connected,
    onFullscreenError,
}: ConsoleToolbarProps): JSX.Element {
    const fullscreen = useFullscreen();
    const connectedCount = players.filter((player) => player.isConnected).length;

    async function toggleFullscreen(): Promise<void> {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else {
                await document.documentElement.requestFullscreen();
            }
        } catch {
            onFullscreenError("Le plein écran n'est pas disponible dans ce navigateur.");
        }
    }

    return (
        <header className="console-toolbar">
            <HostLogo />

            <div className="toolbar-room">
                <span className="small-label">SALON</span>
                <strong>{roomCode || 'EN ATTENTE'}</strong>
            </div>

            <div className="toolbar-players">
                <span className="small-label">JOUEURS ({connectedCount})</span>
                {players.length === 0 ? (
                    <span className="waiting-label">Aucun joueur pour l'instant</span>
                ) : (
                    <ul className="player-chips" aria-label="Joueurs connectés">
                        {players.map((player, index) => (
                            <PlayerChip key={player.playerId || index} player={player} />
                        ))}
                    </ul>
                )}
            </div>

            <div className="toolbar-actions">
                <ConnectionStatus
                    connected={connected}
                    onlineLabel="EN LIGNE"
                    offlineLabel="HORS LIGNE"
                />
                <button type="button" className="fullscreen-button" onClick={toggleFullscreen}>
                    {fullscreen ? '↙ QUITTER LE PLEIN ÉCRAN' : '↗ PLEIN ÉCRAN'}
                </button>
            </div>
        </header>
    );
}

function PlayerChip({ player }: { player: PlayerListInfo }): JSX.Element {
    return (
        <li className="player-chip">
            {player.avatar !== null && (
                <img
                    className="player-chip-avatar"
                    src={avatarImageUrl(player.avatar)}
                    alt=""
                    width={28}
                    height={28}
                />
            )}
            <strong>{player.name}</strong>
            {player.isHost && <span className="host-crown">👑 Hôte</span>}
            <span
                className={
                    player.isConnected
                        ? 'player-state player-state-online'
                        : 'player-state player-state-offline'
                }
            >
                {player.isConnected ? '● En ligne' : '⏳ Connexion perdue...'}
            </span>
        </li>
    );
}
