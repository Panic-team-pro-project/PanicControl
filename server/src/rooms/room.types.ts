import type { AvatarId } from 'common/accounts';

export type RoomPhase = 'lobby' | 'playing';

export interface PlayerAccount {
    userId: string;
    avatar: AvatarId | null;
}
