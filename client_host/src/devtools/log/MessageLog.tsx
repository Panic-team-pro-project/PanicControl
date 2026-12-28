import type { JSX } from 'react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { useMessageLogView } from '../devToolsContext';
import { maxLogEntries, noFilter, countNewSince, filterEntries, sourcesOf } from './logEntries';
import type { LogFilter } from './log.types';
import { exportEntries } from './exportLog';
import LogFilters from './LogFilters';
import LogLine from './LogLine';

const maxShown = 200;

export default function MessageLog({ windowButton }: { windowButton?: ReactNode }): JSX.Element {
    const { entries: live, pause, setPaused, clear } = useMessageLogView();
    const [filter, setFilter] = useState<LogFilter>(noFilter);

    const paused = pause !== null;
    const entries = pause ? pause.entries : live;
    const newCount = pause ? countNewSince(live, pause.lastId) : 0;

    const sources = sourcesOf(entries);
    const shown = filterEntries(entries, filter);
    const newestFirst = shown.slice(-maxShown).reverse();

    function change(patch: Partial<LogFilter>): void {
        setFilter((current) => ({ ...current, ...patch }));
    }

    return (
        <div className="devtools-log">
            <LogFilters filter={filter} sources={sources} onChange={change} />

            <div className="devtools-toolbar">
                <button
                    type="button"
                    className="devtools-secondary"
                    onClick={() => setPaused(!paused)}
                >
                    {paused ? `▶ Reprendre${newCount ? ` (+${newCount})` : ''}` : '⏸ Pause'}
                </button>
                <button
                    type="button"
                    className="devtools-secondary"
                    disabled={live.length === 0 && entries.length === 0}
                    onClick={clear}
                >
                    Vider
                </button>
                <button
                    type="button"
                    className="devtools-secondary"
                    disabled={shown.length === 0}
                    onClick={(e) => exportEntries(shown, e.currentTarget.ownerDocument)}
                >
                    Exporter en JSON
                </button>
                {windowButton}
            </div>

            <p className="devtools-note">
                {paused &&
                    `En pause : ${newCount} nouveau${newCount > 1 ? 'x' : ''} message${newCount > 1 ? 's' : ''} depuis, affiché${newCount > 1 ? 's' : ''} à la reprise. `}
                {shown.length} message{shown.length > 1 ? 's' : ''}
                {shown.length !== entries.length && ` sur ${entries.length}`}
                {shown.length > maxShown && `, les ${maxShown} plus récents affichés`}. Le journal
                garde les {maxLogEntries} derniers.
            </p>

            {entries.length === 0 ? (
                <p className="devtools-empty">
                    Aucun message. Le journal montre ce que la page console et les manettes
                    virtuelles envoient et reçoivent. Les vrais téléphones n'y figurent que du côté
                    de la console.
                </p>
            ) : (
                <ol className="devtools-log-list">
                    {newestFirst.map((entry) => (
                        <LogLine key={entry.id} entry={entry} />
                    ))}
                </ol>
            )}
        </div>
    );
}
