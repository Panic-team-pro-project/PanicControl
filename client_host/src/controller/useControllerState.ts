import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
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

export function useControllerState(sdk: ControllerSDK): ControllerState {
    const [lastStopReason, setLastStopReason] = useState<GameStopReason | null>(null);

    const subscribe = useCallback(
        (notify: () => void) => {
            const offs = [
                sdk.onPromoteToHost(notify),
                sdk.onCatalogueSelection(notify),
                sdk.onGameStarted(notify),
                sdk.onGameStopped(notify),
                sdk.onPlayerStateChanged(notify),
                sdk.onControllerLayout(notify),
            ];
            return () => offs.forEach((off) => off());
        },
        [sdk],
    );

    useEffect(() => {
        const offs = [
            sdk.onGameStopped(setLastStopReason),
            sdk.onGameStarted(() => setLastStopReason(null)),
            sdk.onCatalogueSelection(() => setLastStopReason(null)),
        ];
        return () => offs.forEach((off) => off());
    }, [sdk]);

    return {
        isHost: useSyncExternalStore(subscribe, () => sdk.isHost),
        selectedGame: useSyncExternalStore(subscribe, () => sdk.selectedGame),
        game: useSyncExternalStore(subscribe, () => sdk.game),
        role: useSyncExternalStore(subscribe, () => sdk.role),
        status: useSyncExternalStore(subscribe, () => sdk.status),
        layout: useSyncExternalStore(subscribe, () => sdk.controllerLayout),
        lastStopReason,
    };
}
