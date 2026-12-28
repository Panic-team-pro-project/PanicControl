import { useCallback, useState } from 'react';
import type { PlayerListInfo } from 'sdk';
import { forgetRoomCode, saveRoomCode } from '../../shared/logic/savedSession';
import type { RoomState } from '../console.types';

export function useRoomState(): RoomState {
    const [roomCode, setRoomCode] = useState('');
    const [players, setPlayers] = useState<PlayerListInfo[]>([]);
    const [error, setError] = useState('');

    const enterRoom = useCallback((code: string): void => {
        setRoomCode(code);
        saveRoomCode(code);
    }, []);

    const leaveRoom = useCallback((message: string): void => {
        setError(message);
        forgetRoomCode();
        setRoomCode('');
        setPlayers([]);
    }, []);

    return { roomCode, players, setPlayers, error, setError, enterRoom, leaveRoom };
}
