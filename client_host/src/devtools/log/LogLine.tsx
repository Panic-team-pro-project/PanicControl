import type { JSX } from 'react';
import {
    directionLabels,
    directionSymbols,
    formatPayload,
    formatPayloadFull,
    formatTime,
    isGameError,
} from './logEntries';
import type { LogEntry } from './log.types';

export default function LogLine({ entry }: { entry: LogEntry }): JSX.Element {
    const { direction, event, data, time, source } = entry;
    const summary = formatPayload(data);
    const gameError = isGameError(entry);

    return (
        <li
            className={`devtools-log-line devtools-log-${direction}${gameError ? ' devtools-log-error' : ''}`}
        >
            <details>
                <summary>
                    <time className="devtools-log-time">{formatTime(time)}</time>
                    <span className="devtools-log-direction" title={directionLabels[direction]}>
                        <span aria-hidden="true">{directionSymbols[direction]}</span>
                        <span className="devtools-sr-only">{directionLabels[direction]}</span>
                    </span>
                    <span className="devtools-log-source">{source}</span>
                    {gameError && <span className="devtools-log-badge">Erreur du jeu</span>}
                    <code className="devtools-log-event">{event}</code>
                    {summary && <code className="devtools-log-payload">{summary}</code>}
                </summary>
                <pre>{formatPayloadFull(data)}</pre>
            </details>
        </li>
    );
}
