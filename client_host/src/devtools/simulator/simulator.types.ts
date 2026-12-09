import type { ControllerSDK } from 'sdk';

export interface VirtualControllers {
    controllers: VirtualController[];
    add: (name: string, roomCode: string) => Promise<void>;
    dropConnection: (id: number) => void;
    reconnect: (id: number) => Promise<void>;
    remove: (id: number) => void;
    removeAll: () => void;
}

export type ControllerPhase = 'joining' | 'joined' | 'offline' | 'failed';

export interface VirtualController {
    id: number;
    name: string;
    roomCode: string;
    playerId: string | null;
    phase: ControllerPhase;
    connected: boolean;
    isHost: boolean;
    consoleOnline: boolean;
    error: string;
    sdk: ControllerSDK | null;
}

export interface ControllerConnections {
    connect: (id: number, name: string) => ControllerSDK;
    close: (id: number) => void;
    closeAll: () => void;
}
