import type { JSX } from 'react';

interface ReconnectCardProps {
    roomCode: string;
    disabled: boolean;
    onReconnect: () => void;
    onForget: () => void;
}

export default function ReconnectCard({
    roomCode,
    disabled,
    onReconnect,
    onForget,
}: ReconnectCardProps): JSX.Element {
    return (
        <div className="reconnect-card">
            <div>
                <span className="small-label">PREVIOUS SESSION</span>
                <strong>{roomCode}</strong>
            </div>

            <button onClick={onReconnect} disabled={disabled}>
                RECONNECT →
            </button>

            <button className="forget-button" onClick={onForget}>
                Forget
            </button>
        </div>
    );
}
