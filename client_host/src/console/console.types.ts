import type { Dispatch, RefObject, SetStateAction } from 'react';
import type { ConsoleSDK, GameInfo, GameManifest, GameStopReason, PlayerListInfo } from 'sdk';
import type { GameFailureReason } from './logic/gameWatchdog.types';

export interface RunningGame {
    sdk: ConsoleSDK;
    game: GameInfo;
}

export interface ConsoleSession {
    connected: boolean;
    roomCode: string;
    players: PlayerListInfo[];
    playersRef: RefObject<PlayerListInfo[]>;
    games: GameManifest[];
    selectedGameId: string | null;
    running: RunningGame | null;
    isReconnecting: boolean;
    announcement: string;
    stopNotice: string | null;
    error: string;
    setError: (message: string) => void;
    createRoom: () => Promise<void>;
    failGame: (reason: GameFailureReason) => void;
}

export interface GameRun {
    running: RunningGame | null;
    announcement: string;
    stopNotice: string | null;
    announce: (message: string) => void;
    start: (sdk: ConsoleSDK, game: GameInfo) => void;
    stop: (reason: GameStopReason) => void;
    clear: () => void;
}

export interface RoomState {
    roomCode: string;
    players: PlayerListInfo[];
    setPlayers: Dispatch<SetStateAction<PlayerListInfo[]>>;
    error: string;
    setError: (message: string) => void;
    enterRoom: (code: string) => void;
    leaveRoom: (message: string) => void;
}

export interface CatalogueSetters {
    setConnected: (connected: boolean) => void;
    setGames: (games: GameManifest[]) => void;
    setSelectedGameId: (id: string | null) => void;
    setIsReconnecting: (reconnecting: boolean) => void;
}

export interface ConsoleEventHandlers {
    onConnected: () => void;
    setConnected: (connected: boolean) => void;
    announce: (message: string) => void;
    setPlayers: Dispatch<SetStateAction<PlayerListInfo[]>>;
    setGames: (games: GameManifest[]) => void;
    setSelectedGameId: (id: string | null) => void;
    gameStarted: (game: GameInfo) => void;
    gameStopped: (reason: GameStopReason) => void;
    roomClosed: (message: string) => void;
}
