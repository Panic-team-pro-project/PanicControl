export interface HomeRoom {
    connected: boolean;
    error: string;
    loading: boolean;
    savedRoomCode: string;
    createRoom: () => Promise<void>;
    reconnect: () => Promise<void>;
    forgetRoom: () => void;
}
