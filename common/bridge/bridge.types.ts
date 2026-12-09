import type { BridgeErrorCode, bridgeSource, bridgeVersion } from './bridge.js';
import type { ErrorCode } from '../events/index.js';
import type { GameManifest } from '../gameManifest/index.js';

export type BridgeError = {
    code: ErrorCode | BridgeErrorCode;
    message: string;
};

export type BridgeKind = 'emit' | 'event' | 'request' | 'response';

type BridgeBase = {
    source: typeof bridgeSource;
    version: typeof bridgeVersion;
    event: string;
    payload?: unknown;
};

export type BridgeMessage =
    | (BridgeBase & { kind: 'emit' | 'event' })
    | (BridgeBase & { kind: 'request'; id: string })
    | (BridgeBase & { kind: 'response'; id: string; error?: BridgeError });

export type BridgePlayer = {
    name: string;
    playerId: string;
    isConnected: boolean;
    isHost: boolean;
    role: string | null;
    status: string | null;
};

export type BridgeSnapshot = {
    game: GameManifest;
    players: BridgePlayer[];
};

export interface BridgeErrorPayload {
    message: string;
    stack?: string;
}
