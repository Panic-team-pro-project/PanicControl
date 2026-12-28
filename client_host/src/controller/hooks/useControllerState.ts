import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { ControllerSDK, GameStopReason } from 'sdk';
import type { ControllerState } from '../controller.types';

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
        catalogueFocus: useSyncExternalStore(subscribe, () => sdk.catalogueFocus),
        game: useSyncExternalStore(subscribe, () => sdk.game),
        role: useSyncExternalStore(subscribe, () => sdk.role),
        status: useSyncExternalStore(subscribe, () => sdk.status),
        layout: useSyncExternalStore(subscribe, () => sdk.controllerLayout),
        lastStopReason,
    };
}
