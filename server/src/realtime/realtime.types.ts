import type { AvatarId } from 'common/accounts';
import type { ErrorCode } from 'common/events';
import type { Player } from '../rooms/player.js';
import type { Room } from '../rooms/room.js';

export type AckResponse = { ok: true } | { ok: false; error: { code: ErrorCode; message: string } };

export type Ack = (response: AckResponse) => void;

export interface Sender {
    room: Room;
    roomCode: string;
    isConsole: boolean;
    player: Player | undefined;
}

export interface SocketAccount {
    userId: string;
    nickname: string;
    avatar: AvatarId | null;
}
