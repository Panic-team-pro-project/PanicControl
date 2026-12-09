import type { DevTabId } from './overlay.types';

export const devTabs: readonly { id: DevTabId; label: string }[] = [
    { id: 'simulator', label: 'Manettes virtuelles' },
    { id: 'log', label: 'Journal' },
    { id: 'latency', label: 'Latence' },
];

export function tabIndexForKey(key: string, index: number, count: number): number | null {
    switch (key) {
        case 'ArrowRight':
            return (index + 1) % count;
        case 'ArrowLeft':
            return (index - 1 + count) % count;
        case 'Home':
            return 0;
        case 'End':
            return count - 1;
        default:
            return null;
    }
}
