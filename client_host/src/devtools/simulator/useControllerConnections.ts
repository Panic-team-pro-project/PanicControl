import { useCallback, useEffect, useRef } from 'react';
import { ControllerSDK } from 'sdk';
import { sdkDebug, serverUrl } from '../../config';
import type { RecordTraffic } from '../log/log.types';
import type { ControllerConnections, VirtualController } from './simulator.types';
import { controllerSourceId } from './virtualControllers';

type Update = (id: number, patch: Partial<VirtualController>) => void;

export function useControllerConnections(
    record: RecordTraffic,
    update: Update,
): ControllerConnections {
    const sdks = useRef(new Map<number, ControllerSDK>());

    const close = useCallback(
        (id: number) => {
            sdks.current.get(id)?.disconnect();
            sdks.current.delete(id);
            update(id, { sdk: null });
        },
        [update],
    );

    const connect = useCallback(
        (id: number, name: string): ControllerSDK => {
            close(id);
            const sdk = new ControllerSDK({ serverUrl, debug: sdkDebug });
            sdks.current.set(id, sdk);

            sdk.onTraffic((entry) => record(controllerSourceId(id), name, entry));
            sdk.onConnect(() => update(id, { connected: true }));
            sdk.onDisconnect(() => update(id, { connected: false }));
            sdk.onPromoteToHost(() => update(id, { isHost: true }));
            sdk.onConsoleDisconnected(() => update(id, { consoleOnline: false }));
            sdk.onConsoleReconnected(() => update(id, { consoleOnline: true }));
            return sdk;
        },
        [close, record, update],
    );

    const closeAll = useCallback(() => {
        for (const sdk of sdks.current.values()) sdk.disconnect();
        sdks.current.clear();
    }, []);

    useEffect(() => closeAll, [closeAll]);

    return { connect, close, closeAll };
}
