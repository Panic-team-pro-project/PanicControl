import type { JSX } from 'react';
import type { TrafficDirection } from 'sdk';
import { directionLabels, directionSymbols } from './logEntries';
import type { LogFilter, LogSource } from './log.types';

const logDirections = Object.keys(directionLabels) as TrafficDirection[];

interface LogFiltersProps {
    filter: LogFilter;
    sources: LogSource[];
    onChange: (patch: Partial<LogFilter>) => void;
}

export default function LogFilters({ filter, sources, onChange }: LogFiltersProps): JSX.Element {
    return (
        <div className="devtools-toolbar" role="group" aria-label="Filtres du journal">
            <div className="devtools-field">
                <label htmlFor="devtools-log-source">Source</label>
                <select
                    id="devtools-log-source"
                    value={filter.sourceId}
                    onChange={(e) => onChange({ sourceId: e.target.value })}
                >
                    <option value="">Toutes</option>
                    {sources.map(({ sourceId, source }) => (
                        <option key={sourceId} value={sourceId}>
                            {source}
                        </option>
                    ))}
                </select>
            </div>
            <div className="devtools-field">
                <label htmlFor="devtools-log-direction">Sens</label>
                <select
                    id="devtools-log-direction"
                    value={filter.direction}
                    onChange={(e) =>
                        onChange({ direction: e.target.value as TrafficDirection | '' })
                    }
                >
                    <option value="">Tous</option>
                    {logDirections.map((direction) => (
                        <option key={direction} value={direction}>
                            {directionSymbols[direction]} {directionLabels[direction]}
                        </option>
                    ))}
                </select>
            </div>
            <div className="devtools-field">
                <label htmlFor="devtools-log-event">Événement</label>
                <input
                    id="devtools-log-event"
                    type="search"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="game_message"
                    value={filter.event}
                    onChange={(e) => onChange({ event: e.target.value })}
                />
            </div>
        </div>
    );
}
