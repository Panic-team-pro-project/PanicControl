import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ConsoleSDK } from 'sdk';
import { serverUrl } from '../../config';
import { errorMessage } from '../../shared/logic/errorMessage';
import { enterFullscreen, exitFullscreen } from '../../shared/logic/fullscreen';
import { forgetRoomCode, loadRoomCode, saveRoomCode } from '../../shared/logic/savedSession';
import type { HomeRoom } from '../home.types';

export function useHomeRoom(): HomeRoom {
    const navigate = useNavigate();
    const sdkRef = useRef<ConsoleSDK | null>(null);
    const [connected, setConnected] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [savedRoomCode, setSavedRoomCode] = useState(loadRoomCode);

    useEffect(() => {
        const sdk = new ConsoleSDK({ serverUrl, debug: false });
        sdkRef.current = sdk;
        sdk.onConnect(() => setConnected(true));
        sdk.onDisconnect(() => setConnected(false));

        return () => {
            sdk.disconnect();
            sdkRef.current = null;
        };
    }, []);

    async function createRoom(): Promise<void> {
        if (!sdkRef.current || loading) return;

        setLoading(true);
        setError('');

        const fullscreen = enterFullscreen();
        try {
            const code = await sdkRef.current.createRoom();
            saveRoomCode(code);
            setSavedRoomCode(code);
            await fullscreen;
            navigate('/console');
        } catch (err) {
            setError(errorMessage(err, 'Unable to create the room.'));
            await exitFullscreen();
        } finally {
            setLoading(false);
        }
    }

    async function reconnect(): Promise<void> {
        if (!sdkRef.current || !savedRoomCode || loading) return;

        setLoading(true);
        setError('');
        try {
            await enterFullscreen();
            navigate('/console');
        } finally {
            setLoading(false);
        }
    }

    function forgetRoom(): void {
        forgetRoomCode();
        setSavedRoomCode('');
    }

    return { connected, error, loading, savedRoomCode, createRoom, reconnect, forgetRoom };
}
