import type { JSX } from 'react';
import { useEffect, useRef } from 'react';
import type { ConsoleSDK, GameInfo, PlayerListInfo, TrafficEntry } from 'sdk';
import { gameLoadTimeoutMs } from '../../config';
import { createGameBridge } from '../logic/gameBridge';
import { createGameWatchdog } from '../logic/gameWatchdog';
import type { GameFailureReason, GameWatchdog } from '../logic/gameWatchdog.types';
import './GameFrame.css';

interface GameFrameProps {
    sdk: ConsoleSDK;
    game: GameInfo;
    getPlayers: () => PlayerListInfo[];
    onFailure: (reason: GameFailureReason) => void;
    onTraffic?: (entry: TrafficEntry) => void;
}

export default function GameFrame({
    sdk,
    game,
    getPlayers,
    onFailure,
    onTraffic,
}: GameFrameProps): JSX.Element {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const getPlayersRef = useRef(getPlayers);
    const gameRef = useRef(game);
    const onFailureRef = useRef(onFailure);
    const onTrafficRef = useRef(onTraffic);
    const watchdogRef = useRef<GameWatchdog | null>(null);

    useEffect(() => {
        getPlayersRef.current = getPlayers;
        gameRef.current = game;
        onFailureRef.current = onFailure;
        onTrafficRef.current = onTraffic;
    }, [getPlayers, game, onFailure, onTraffic]);

    const { id: gameId, screenUrl } = game;

    useEffect(() => {
        const watchdog = createGameWatchdog({
            loadTimeoutMs: gameLoadTimeoutMs,
            sendPing: () => bridge.ping(),
            onFailure: (reason) => onFailureRef.current(reason),
        });
        watchdogRef.current = watchdog;
        const bridge = createGameBridge({
            sdk,
            getGame: () => gameRef.current,
            getPlayers: () => getPlayersRef.current(),
            getTarget: () => iframeRef.current?.contentWindow ?? null,
            onReady: () => watchdog.ready(),
            onPong: () => watchdog.pong(),
            onTraffic: (entry) => onTrafficRef.current?.(entry),
            onGameError: (error) =>
                console.error('[PanicControl] Erreur du jeu :', error.message, error.stack ?? ''),
        });
        const listener = (event: MessageEvent) => bridge.handleMessage(event);
        const onVisibility = () => (document.hidden ? watchdog.pause() : watchdog.resume());
        window.addEventListener('message', listener);
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            window.removeEventListener('message', listener);
            document.removeEventListener('visibilitychange', onVisibility);
            watchdog.dispose();
            watchdogRef.current = null;
            bridge.dispose();
        };
    }, [sdk, gameId, screenUrl]);

    return (
        <iframe
            ref={iframeRef}
            src={game.screenUrl}
            sandbox="allow-scripts"
            title={game.name}
            className="game-frame"
            referrerPolicy="no-referrer"
            onLoad={() => {
                iframeRef.current?.focus();
                watchdogRef.current?.frameLoaded();
            }}
        />
    );
}
