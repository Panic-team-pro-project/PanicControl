import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ConsoleSDK } from 'sdk';
import type { AccessibilityFeature, GameInfo, GameManifest, PlayerListInfo } from 'sdk';
import { PUBLIC_URL, SDK_DEBUG, SERVER_URL } from '../config';
import GameFrame from '../components/GameFrame';
import { gameStopMessage, isGameFailure } from '../lib/gameStopMessages';
import type { GameFailureReason } from '../lib/gameWatchdog';
import { useConsoleRoom, useDevTools } from '../devtools/devToolsContext';
import '../css/client_host.css';

const FEATURE_LABELS: Record<AccessibilityFeature, string> = {
    colorBlind: 'Mode daltonien',
    textSize: 'Taille du texte',
    slowDown: 'Ralentissement',
    textToSpeech: 'Lecture à voix haute',
    subtitles: 'Sous-titres',
    noFlashing: 'Sans effets clignotants',
    noVibration: 'Sans vibrations',
};

function playersLabel(game: GameManifest): string {
    const unit = (n: number) => (n > 1 ? 'joueurs' : 'joueur');
    if (game.minPlayers === game.maxPlayers) return `${game.minPlayers} ${unit(game.maxPlayers)}`;
    return `${game.minPlayers} à ${game.maxPlayers} joueurs`;
}

export default function Console() {
    const [connected, setConnected] = useState(false);
    const [roomCode, setRoomCode] = useState('');
    const [players, setPlayers] = useState<PlayerListInfo[]>([]);
    const [error, setError] = useState('');
    const [games, setGames] = useState<GameManifest[]>([]);
    const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
    const [running, setRunning] = useState<{ sdk: ConsoleSDK; game: GameInfo } | null>(null);
    const runningGame = running?.game ?? null;
    const [isReconnecting, setIsReconnecting] = useState(false);
    const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);
    const [announcement, setAnnouncement] = useState('');
    const [stopNotice, setStopNotice] = useState<string | null>(null);

    const sdkRef = useRef<ConsoleSDK | null>(null);
    const playersRef = useRef<PlayerListInfo[]>([]);
    const catalogueTitleRef = useRef<HTMLHeadingElement>(null);
    const pageTitleRef = useRef<HTMLHeadingElement>(null);
    const wasRunningRef = useRef(false);

    // Developer mode
    useConsoleRoom(roomCode);
    const { registerConsole, logGameTraffic } = useDevTools();

    useEffect(() => {
        playersRef.current = players;
    }, [players]);

    useEffect(() => {
        if (runningGame) {
            wasRunningRef.current = true;
        } else if (wasRunningRef.current) {
            wasRunningRef.current = false;
            (catalogueTitleRef.current ?? pageTitleRef.current)?.focus();
        }
    }, [runningGame]);

    useEffect(() => {
        const handleFullscreenChange = () => setFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handleFullscreenChange);
        return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
    }, []);

    useEffect(() => {
        const sdk = new ConsoleSDK({ serverUrl: SERVER_URL, debug: SDK_DEBUG });
        sdkRef.current = sdk;
        const unregisterConsole = registerConsole(sdk);

        async function reconnect(code: string) {
            setIsReconnecting(true);
            setError('');
            try {
                const activeRoomCode = await sdk.reconnectToRoom(code);
                setRoomCode(activeRoomCode);
                localStorage.setItem('console_room_code', activeRoomCode);
            } catch (err) {
                setError(
                    (err instanceof Error && err.message) ||
                        'Impossible de se reconnecter au salon.',
                );
                localStorage.removeItem('console_room_code');
                setRoomCode('');
                setPlayers([]);
            } finally {
                setIsReconnecting(false);
            }
        }

        sdk.onConnect(() => {
            setConnected(true);
            setError('');

            const savedRoomCode = localStorage.getItem('console_room_code');
            if (savedRoomCode) {
                void reconnect(savedRoomCode);
            }
        });

        sdk.onDisconnect((reason) => {
            setConnected(false);
            setAnnouncement(`Connexion au serveur perdue (${reason}), reconnexion en cours`);
        });

        sdk.onUpdatePlayers((updatedPlayers) => {
            setPlayers(Array.isArray(updatedPlayers) ? updatedPlayers : []);
        });

        sdk.onCatalogue((catalogue) => {
            setGames(catalogue.games);
            setSelectedGameId(catalogue.selectedGameId);
        });

        sdk.onCatalogueSelection((selectedGame) => {
            setSelectedGameId(selectedGame?.id ?? null);
            if (selectedGame) setAnnouncement(`Jeu sélectionné : ${selectedGame.name}`);
        });

        sdk.onGameStarted((game) => {
            setRunning({ sdk, game });
            setStopNotice(null);
            setAnnouncement(`Partie lancée : ${game.name}`);
        });

        sdk.onGameStopped((reason) => {
            setRunning(null);
            setAnnouncement(gameStopMessage(reason));
            setStopNotice(isGameFailure(reason) ? gameStopMessage(reason) : null);
        });

        sdk.onRoomClosed((message) => {
            setRunning(null);
            setError(`Salon fermé : ${message}`);
            setRoomCode('');
            setPlayers([]);
            localStorage.removeItem('console_room_code');
        });

        sdk.onDisconnectedUser((playerId) => {
            setPlayers((prevPlayers) =>
                prevPlayers.filter((player) => player.playerId !== playerId),
            );
        });

        return () => {
            unregisterConsole();
            sdk.disconnect();
            sdkRef.current = null;
        };
    }, [registerConsole]);

    async function createRoom() {
        if (!sdkRef.current) {
            setError("Le SDK n'est pas initialisé.");
            return;
        }

        try {
            setError('');
            const code = await sdkRef.current.createRoom();
            setRoomCode(code);
            localStorage.setItem('console_room_code', code);
        } catch (err) {
            setError(
                (err instanceof Error && err.message) || 'Erreur lors de la création du salon.',
            );
        }
    }

    async function toggleFullscreen() {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else {
                await document.documentElement.requestFullscreen();
            }
        } catch {
            setError("Le plein écran n'est pas disponible dans ce navigateur.");
        }
    }

    const connectedPlayers = players.filter((player) => player.isConnected);
    const hasPlayers = connectedPlayers.length > 0;
    const controllerUrl = `${PUBLIC_URL}/controller?roomCode=${encodeURIComponent(roomCode)}`;

    function handleGameFailure(reason: GameFailureReason) {
        const message = gameStopMessage(reason);
        setRunning(null);
        setAnnouncement(message);
        setStopNotice(message);
        sdkRef.current?.stopGame(reason).catch((err: unknown) => {
            console.warn('[PanicControl] Arrêt du jeu refusé :', err);
        });
    }

    return (
        <div className="console-screen">
            <p className="sr-only" aria-live="polite">
                {announcement}
            </p>

            {running ? (
                <>
                    <GameFrame
                        sdk={running.sdk}
                        game={running.game}
                        getPlayers={() => playersRef.current}
                        onFailure={handleGameFailure}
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
                    <header className="console-toolbar">
                        <Link to="/" className="host-logo">
                            <span className="logo-icon" aria-hidden="true">
                                P
                            </span>
                            PANIC<span>CONTROL</span>
                        </Link>

                        <div className="toolbar-room">
                            <span className="small-label">SALON</span>
                            <strong>{roomCode || 'EN ATTENTE'}</strong>
                        </div>

                        <div className="toolbar-players">
                            <span className="small-label">JOUEURS ({connectedPlayers.length})</span>

                            {players.length === 0 ? (
                                <span className="waiting-label">Aucun joueur pour l'instant</span>
                            ) : (
                                <ul className="player-chips" aria-label="Joueurs connectés">
                                    {players.map((player, index) => (
                                        <li className="player-chip" key={player.playerId || index}>
                                            <strong>{player.name}</strong>
                                            {player.isHost && (
                                                <span className="host-crown">👑 Hôte</span>
                                            )}
                                            <span
                                                className={
                                                    player.isConnected
                                                        ? 'player-state player-state-online'
                                                        : 'player-state player-state-offline'
                                                }
                                            >
                                                {player.isConnected
                                                    ? '● En ligne'
                                                    : '⏳ Connexion perdue...'}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>

                        <div className="toolbar-actions">
                            <div className="host-status">
                                <span className={`status-dot ${connected ? 'online' : ''}`} />
                                {connected ? 'EN LIGNE' : 'HORS LIGNE'}
                            </div>

                            <button
                                type="button"
                                className="fullscreen-button"
                                onClick={toggleFullscreen}
                            >
                                {fullscreen ? '↙ QUITTER LE PLEIN ÉCRAN' : '↗ PLEIN ÉCRAN'}
                            </button>
                        </div>
                    </header>

                    {!roomCode ? (
                        <section className="console-loading" aria-labelledby="console-title">
                            <h1 ref={pageTitleRef} tabIndex={-1} id="console-title">
                                Console PanicControl
                            </h1>

                            {!connected || isReconnecting ? (
                                <p>Connexion au salon en cours...</p>
                            ) : (
                                <>
                                    <p>Aucun salon actif. Créez un salon pour lancer une partie.</p>
                                    <button
                                        type="button"
                                        className="neon-button"
                                        onClick={createRoom}
                                    >
                                        Créer le salon
                                    </button>
                                </>
                            )}

                            <Link to="/" className="console-back">
                                Retour à l'accueil
                            </Link>
                        </section>
                    ) : !hasPlayers ? (
                        <section className="waiting-room">
                            <div className="waiting-content">
                                <div className="hero-tag">
                                    <span /> SALON CRÉÉ
                                </div>

                                <h1 ref={pageTitleRef} tabIndex={-1}>
                                    Prêts à <span>jouer ?</span>
                                </h1>

                                <p>
                                    Scannez le QR code avec votre téléphone pour rejoindre le salon.
                                </p>

                                <div className="qr-container">
                                    <QRCodeSVG
                                        value={controllerUrl}
                                        size={220}
                                        level="H"
                                        bgColor="#ffffff"
                                        fgColor="#080b09"
                                        title="QR code pour rejoindre le salon"
                                    />
                                </div>

                                <div className="room-code-display">
                                    <span className="small-label">CODE DU SALON</span>
                                    <strong>{roomCode}</strong>
                                </div>

                                <div className="waiting-indicator">
                                    <span className="waiting-animation" aria-hidden="true" />
                                    EN ATTENTE DE JOUEURS
                                </div>
                            </div>

                            <div className="waiting-side">
                                <div className="waiting-icon" aria-hidden="true">
                                    🎮
                                </div>
                                <h2>Vos téléphones sont les manettes.</h2>
                                <p>
                                    Ouvrez l'appareil photo de votre téléphone, scannez le QR code
                                    et rejoignez le salon.
                                </p>

                                <div className="player-count">
                                    <strong>{connectedPlayers.length}</strong>
                                    <span>JOUEUR CONNECTÉ</span>
                                </div>
                            </div>
                        </section>
                    ) : (
                        <section className="game-library" aria-labelledby="library-title">
                            <div className="library-heading">
                                <div>
                                    <div className="hero-tag">
                                        <span /> SESSION MULTIJOUEUR
                                    </div>

                                    <h1 id="library-title" ref={pageTitleRef} tabIndex={-1}>
                                        Choisissez votre <span>jeu.</span>
                                    </h1>

                                    <p>
                                        L'hôte choisit le jeu avec la croix de sa manette, puis
                                        appuie sur OK.
                                    </p>
                                </div>

                                <div className="library-player-count">
                                    <strong>{connectedPlayers.length}</strong>
                                    {connectedPlayers.length > 1 ? 'JOUEURS PRÊTS' : 'JOUEUR PRÊT'}
                                </div>
                            </div>

                            <h2 id="catalogue-title" tabIndex={-1} ref={catalogueTitleRef}>
                                Catalogue des jeux
                            </h2>

                            {stopNotice && <p className="console-error">{stopNotice}</p>}

                            {games.length === 0 ? (
                                <p className="catalogue-empty">
                                    Aucun jeu disponible pour l'instant
                                </p>
                            ) : (
                                <ul className="game-grid">
                                    {games.map((game) => {
                                        const isSelected = game.id === selectedGameId;
                                        return (
                                            <li
                                                key={game.id}
                                                className={
                                                    isSelected
                                                        ? 'console-game-card console-game-card-selected'
                                                        : 'console-game-card'
                                                }
                                                aria-current={isSelected ? 'true' : undefined}
                                            >
                                                <div className="game-details">
                                                    {isSelected && (
                                                        <span className="selected-badge">
                                                            ✔ Sélectionné
                                                        </span>
                                                    )}
                                                    <h3>{game.name}</h3>
                                                    <p>
                                                        {playersLabel(game)} · ≈{' '}
                                                        {game.durationMinutes} min
                                                    </p>
                                                    {game.description && <p>{game.description}</p>}
                                                    {game.accessibilityFeatures.length === 0 ? (
                                                        <p>
                                                            Aucune option d'accessibilité déclarée
                                                        </p>
                                                    ) : (
                                                        <ul className="feature-list">
                                                            {game.accessibilityFeatures.map(
                                                                (feature) => (
                                                                    <li key={feature}>
                                                                        {FEATURE_LABELS[feature]}
                                                                    </li>
                                                                ),
                                                            )}
                                                        </ul>
                                                    )}
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}

                            <div className="library-footer">
                                <span>PANICCONTROL</span>
                                <span>
                                    {connectedPlayers.length}{' '}
                                    {connectedPlayers.length > 1
                                        ? 'JOUEURS EN LIGNE'
                                        : 'JOUEUR EN LIGNE'}
                                </span>
                            </div>
                        </section>
                    )}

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
