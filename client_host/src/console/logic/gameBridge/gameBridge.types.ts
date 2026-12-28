import type {
    BridgeErrorPayload,
    BridgeMessage,
    TrafficDirection,
    ControllerLayout,
    EndGamePayload,
    GameManifest,
    PlayerListInfo,
    TrafficEntry,
} from 'sdk';

export interface BridgeConsole {
    broadcast(type: string, data?: unknown): void;
    sendToPlayer(playerId: string, type: string, data?: unknown): Promise<void>;
    setPlayerRole(playerId: string, role: string | null): Promise<void>;
    setPlayerStatus(playerId: string, status: string | null): Promise<void>;
    setControllerLayout(layout: ControllerLayout, playerId?: string): Promise<void>;
    endGame(payload: EndGamePayload): Promise<void>;
    unlockAchievement(playerId: string, achievementId: string): Promise<void>;
    measureServerLatency(timeoutMs?: number): Promise<number>;
    measureLatency(playerId: string, timeoutMs?: number): Promise<number>;
    onAnyAction(callback: (playerId: string, type: string, data: unknown) => void): () => void;
    onUpdatePlayers(callback: (players: PlayerListInfo[]) => void): () => void;
    onDisconnectedUser(callback: (playerId: string) => void): () => void;
}

export interface BridgeTarget {
    postMessage(message: unknown, targetOrigin: string): void;
}

export interface GameBridgeOptions {
    sdk: BridgeConsole;
    getTarget: () => BridgeTarget | null;
    getGame: () => GameManifest;
    getPlayers: () => PlayerListInfo[];
    onReady?: () => void;
    onPong?: () => void;
    onGameError?: (error: BridgeErrorPayload) => void;
    onTraffic?: (entry: TrafficEntry) => void;
}

export interface GameBridge {
    handleMessage(event: { source: unknown; data: unknown }): void;
    ping(): void;
    dispose(): void;
}

export interface BridgeErrorBody {
    code: string;
    message: string;
}

export type SendGameEvent = (event: string, payload?: unknown) => void;

export type GameRequestRun = (() => Promise<void> | void) | null;

export interface BridgePoster {
    trace(direction: TrafficDirection, message: Record<string, unknown>): void;
    sendEvent: SendGameEvent;
    fail(message: BridgeMessage, error: BridgeErrorBody): void;
    succeed(message: BridgeMessage): void;
    close(): void;
}
