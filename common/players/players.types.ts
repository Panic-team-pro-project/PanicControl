import type { AvatarId } from '../accounts/index.js';

/** A player as the console sees it in the player list. */
export interface PlayerInfo {
    name: string;
    playerId: string;
    isConnected: boolean;
    isHost: boolean;
    /** Secret of the player, set by the game. Private to the player and the screen: never display it to everyone. */
    role: string | null;
    /** Short state of the player (alive, ready...), set by the game. */
    status: string | null;
    avatar: AvatarId | null;
}
