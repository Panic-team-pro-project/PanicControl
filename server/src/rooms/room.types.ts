export type RoomPhase = 'lobby' | 'playing';

export interface PlayerInfo {
    name: string;
    playerId: string;
    isConnected: boolean;
    isHost: boolean;
    role: string | null;
    status: string | null;
}
