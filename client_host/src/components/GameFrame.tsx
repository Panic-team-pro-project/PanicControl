import { useEffect, useRef } from 'react';
import type { ConsoleSDK, GameInfo, PlayerListInfo } from 'sdk';
import { createGameBridge } from '../lib/gameBridge';
import '../css/game_frame.css';

interface GameFrameProps {
    sdk: ConsoleSDK;
    game: GameInfo;
    getPlayers: () => PlayerListInfo[];
}

export default function GameFrame({ sdk, game, getPlayers }: GameFrameProps) {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const getPlayersRef = useRef(getPlayers);
    const gameRef = useRef(game);

    useEffect(() => {
        getPlayersRef.current = getPlayers;
        gameRef.current = game;
    }, [getPlayers, game]);

    const { id: gameId, screenUrl } = game;

    useEffect(() => {
        const bridge = createGameBridge({
            sdk,
            getGame: () => gameRef.current,
            getPlayers: () => getPlayersRef.current(),
            getTarget: () => iframeRef.current?.contentWindow ?? null,
        });
        const listener = (event: MessageEvent) => bridge.handleMessage(event);
        window.addEventListener('message', listener);

        return () => {
            window.removeEventListener('message', listener);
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
            onLoad={() => iframeRef.current?.focus()}
        />
    );
}
