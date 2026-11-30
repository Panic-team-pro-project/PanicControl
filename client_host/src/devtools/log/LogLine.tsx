import {
    DIRECTION_LABELS,
    DIRECTION_SYMBOLS,
    formatPayload,
    formatPayloadFull,
    formatTime,
} from './logEntries';
import type { LogEntry } from './logEntries';

export default function LogLine({ entry }: { entry: LogEntry }) {
    const { direction, event, data, time, source } = entry;
    const summary = formatPayload(data);

    return (
        <li className={`devtools-log-line devtools-log-${direction}`}>
            <details>
                <summary>
                    <time className="devtools-log-time">{formatTime(time)}</time>
                    <span className="devtools-log-direction" title={DIRECTION_LABELS[direction]}>
                        <span aria-hidden="true">{DIRECTION_SYMBOLS[direction]}</span>
                        <span className="devtools-sr-only">{DIRECTION_LABELS[direction]}</span>
                    </span>
                    <span className="devtools-log-source">{source}</span>
                    <code className="devtools-log-event">{event}</code>
                    {summary && <code className="devtools-log-payload">{summary}</code>}
                </summary>
                <pre>{formatPayloadFull(data)}</pre>
            </details>
        </li>
    );
}
