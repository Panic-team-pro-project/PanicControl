import { useCallback, useMemo, useRef, useState } from 'react';
import { errorMessage } from '../../shared/logic/errorMessage';
import type { RecordTraffic } from '../log/log.types';
import { newController } from './virtualControllers';
import { useControllerConnections } from './useControllerConnections';
import type { VirtualController, VirtualControllers } from './simulator.types';

export function useVirtualControllers(record: RecordTraffic): VirtualControllers {
    const [controllers, setControllers] = useState<VirtualController[]>([]);
    const nextId = useRef(1);
    const update = useCallback((id: number, patch: Partial<VirtualController>) => {
        setControllers((list) => list.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    }, []);

    const { connect, close, closeAll } = useControllerConnections(record, update);

    const add = useCallback(
        async (name: string, roomCode: string) => {
            const id = nextId.current++;
            setControllers((list) => [...list, newController(id, name, roomCode)]);

            const sdk = connect(id, name);
            try {
                const playerId = await sdk.joinRoom(roomCode, name);
                update(id, { phase: 'joined', playerId, isHost: sdk.isHost, error: '', sdk });
            } catch (err) {
                close(id);
                update(id, { phase: 'failed', connected: false, error: errorText(err) });
            }
        },
        [close, connect, update],
    );

    const dropConnection = useCallback(
        (id: number) => {
            close(id);
            update(id, { phase: 'offline', connected: false, error: '' });
        },
        [close, update],
    );

    const reconnect = useCallback(
        async (id: number) => {
            const controller = controllers.find((c) => c.id === id);
            if (!controller?.playerId) return;

            update(id, { phase: 'joining', error: '' });
            const sdk = connect(id, controller.name);
            try {
                const playerId = await sdk.reconnectToRoom(
                    controller.roomCode,
                    controller.name,
                    controller.playerId,
                );
                update(id, { phase: 'joined', playerId, isHost: sdk.isHost, sdk });
            } catch (err) {
                close(id);
                update(id, { phase: 'offline', connected: false, error: errorText(err) });
            }
        },
        [close, connect, controllers, update],
    );

    const remove = useCallback(
        (id: number) => {
            close(id);
            setControllers((list) => list.filter((c) => c.id !== id));
        },
        [close],
    );

    const removeAll = useCallback(() => {
        closeAll();
        setControllers([]);
    }, [closeAll]);

    return useMemo(
        () => ({ controllers, add, dropConnection, reconnect, remove, removeAll }),
        [controllers, add, dropConnection, reconnect, remove, removeAll],
    );
}

function errorText(err: unknown): string {
    return errorMessage(err, 'Impossible de rejoindre le salon.');
}
