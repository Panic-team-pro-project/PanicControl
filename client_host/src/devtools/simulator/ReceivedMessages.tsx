import type { JSX } from 'react';
import { useMessageLogView } from '../devToolsContext';
import { formatPayload, receivedMessages } from '../log/logEntries';
import { controllerSourceId } from './virtualControllers';

// The last game messages this controller received, taken from the log
export default function ReceivedMessages({ id }: { id: number }): JSX.Element | null {
    const { entries } = useMessageLogView();
    const messages = receivedMessages(entries, controllerSourceId(id));
    if (messages.length === 0) return null;

    return (
        <div className="devtools-received">
            <p className="devtools-note">Derniers messages reçus</p>
            <ul>
                {messages.map(({ id: entryId, type, data, isPrivate }) => (
                    <li key={entryId}>
                        <span title={isPrivate ? 'Privé' : 'À tous'}>
                            <span aria-hidden="true">{isPrivate ? '🔒' : '📢'}</span>
                            <span className="devtools-sr-only">
                                {isPrivate ? 'Privé : ' : 'À tous : '}
                            </span>
                        </span>{' '}
                        <code>{type}</code> {formatPayload(data, 40)}
                    </li>
                ))}
            </ul>
        </div>
    );
}
