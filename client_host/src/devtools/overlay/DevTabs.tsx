import type { JSX, KeyboardEvent } from 'react';
import { devTabs, tabIndexForKey } from './tabNavigation';
import type { DevTabId } from './overlay.types';

interface DevTabsProps {
    tab: DevTabId;
    onSelect: (tab: DevTabId) => void;
}

export default function DevTabs({ tab, onSelect }: DevTabsProps): JSX.Element {
    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
        const index = devTabs.findIndex((t) => t.id === tab);
        const next = tabIndexForKey(event.key, index, devTabs.length);
        const target = next === null ? undefined : devTabs[next];
        if (!target) return;

        event.preventDefault();
        onSelect(target.id);
        document.getElementById(`devtools-tab-${target.id}`)?.focus();
    }

    return (
        <div className="devtools-tabs" role="tablist" aria-label="Outils">
            {devTabs.map(({ id, label }) => (
                <button
                    key={id}
                    id={`devtools-tab-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    aria-controls={`devtools-panel-${id}`}
                    tabIndex={tab === id ? 0 : -1}
                    onClick={() => onSelect(id)}
                    onKeyDown={onKeyDown}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}
