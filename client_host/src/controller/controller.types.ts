import type { ControllerLayout, ControllerSDK, GameManifest, GameStopReason } from 'sdk';

export interface ControllerState {
    isHost: boolean;
    selectedGame: GameManifest | null;
    game: GameManifest | null;
    role: string | null;
    status: string | null;
    layout: ControllerLayout | null;
    lastStopReason: GameStopReason | null;
}

export interface ControllerSession {
    connected: boolean;
    joinedSdk: ControllerSDK | null;
    error: string;
    feedback: string;
    joining: boolean;
    join: (code: string, name: string) => Promise<boolean>;
}
