import type {
    CatalogueFocus,
    ControllerLayout,
    ControllerSDK,
    GameManifest,
    GameStopReason,
} from 'sdk';
import type { AvatarId } from 'common/accounts';

export interface ControllerState {
    isHost: boolean;
    selectedGame: GameManifest | null;
    catalogueFocus: CatalogueFocus;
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

export interface JoinIdentityInput {
    status: 'loading' | 'guest' | 'signedIn';
    nickname: string | null;
    avatar: AvatarId | null;
    token: string | null;
    playAsGuest: boolean;
}

export interface JoinIdentity {
    mode: 'pending' | 'account' | 'guest';
    token: string | null;
    lockedName: string | null;
    avatar: AvatarId | null;
}
