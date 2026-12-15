import type { JSX } from 'react';

interface ConnectionStatusProps {
    connected: boolean;
    onlineLabel: string;
    offlineLabel: string;
}

export default function ConnectionStatus({
    connected,
    onlineLabel,
    offlineLabel,
}: ConnectionStatusProps): JSX.Element {
    return (
        <div className="host-status">
            <span className={`status-dot ${connected ? 'online' : ''}`} />
            {connected ? onlineLabel : offlineLabel}
        </div>
    );
}
