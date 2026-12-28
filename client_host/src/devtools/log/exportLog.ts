import type { LogEntry } from './log.types';

export function exportEntries(entries: LogEntry[], doc: Document): void {
    const json = JSON.stringify(
        entries.map(({ time, source, direction, event, data }) => ({
            time: new Date(time).toISOString(),
            source,
            direction,
            event,
            data,
        })),
        null,
        2,
    );
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = doc.createElement('a');
    link.href = url;
    link.download = `panic-control-log-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
}
