import { useEffect, useRef, useState } from 'react';
import { ControllerSDK } from 'sdk';
import { sdkDebug, serverUrl } from '../../config';
import { errorMessage } from '../../shared/logic/errorMessage';
import { forgetPlayerId, loadPlayerId, savePlayerId } from '../../shared/logic/savedSession';
import { joinRefusalMessage, playerAlreadyConnected } from '../logic/controllerUi';
import type { ControllerSession, JoinIdentity } from '../controller.types';

export function useControllerSession(
    identity: Pick<JoinIdentity, 'mode' | 'token'>,
): ControllerSession {
    const sdkRef = useRef<ControllerSDK | null>(null);
    const [connected, setConnected] = useState(false);
    const [joinedSdk, setJoinedSdk] = useState<ControllerSDK | null>(null);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('En attente de connexion...');
    const [joining, setJoining] = useState(false);

    const { mode, token } = identity;

    useEffect(() => {
        if (mode === 'pending') {
            return undefined;
        }

        const sdk = new ControllerSDK({ serverUrl, debug: sdkDebug, ...(token ? { token } : {}) });
        sdkRef.current = sdk;

        sdk.onConnect(() => {
            setConnected(true);
            setFeedback('Connecté au serveur !');
        });
        sdk.onDisconnect((reason) => {
            setConnected(false);
            setFeedback(`Connexion perdue (${reason}). Reconnexion...`);
        });
        sdk.onPromoteToHost(() => setFeedback("Tu es maintenant l'hôte du salon !"));
        sdk.onConsoleDisconnected((message) => {
            setFeedback(`La console s'est déconnecté. Reconnexion... (${message})`);
        });
        sdk.onConsoleReconnected((message) => {
            setFeedback(`La console est de retour ! (${message})`);
        });

        return () => {
            sdk.disconnect();
            setConnected(false);
            sdkRef.current = null;
        };
    }, [mode, token]);

    async function join(code: string, name: string): Promise<boolean> {
        setError('');
        if (!code || !name) {
            setError('Remplis le code du salon et ton pseudo.');
            return false;
        }
        if (!sdkRef.current) {
            setError("Le SDK n'est pas initialisé.");
            return false;
        }

        setJoining(true);
        const savedPlayerId = loadPlayerId();
        try {
            const assignedPlayerId = savedPlayerId
                ? await sdkRef.current.reconnectToRoom(code, name, savedPlayerId)
                : await sdkRef.current.joinRoom(code, name);
            savePlayerId(assignedPlayerId);
            setJoinedSdk(sdkRef.current);
            setFeedback('Manette prête !');
            return true;
        } catch (err) {
            const refusal = joinRefusalMessage(err);

            if (err instanceof Error && err.message === playerAlreadyConnected) {
                setError(refusal ?? '');
                return false;
            }
            if (savedPlayerId) {
                forgetPlayerId();
            }

            setError(refusal ?? errorMessage(err, 'Impossible de rejoindre le salon.'));
            return false;
        } finally {
            setJoining(false);
        }
    }

    return { connected, joinedSdk, error, feedback, joining, join };
}
