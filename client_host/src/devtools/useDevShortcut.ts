import { useEffect } from 'react';
import { isDevShortcut } from './devMode';

/** Ctrl+Shift+D (Cmd+Shift+D on Mac) toggles developer mode. */
export function useDevShortcut(enabled: boolean, setEnabled: (on: boolean) => void): void {
    useEffect(() => {
        function onKeyDown(event: KeyboardEvent): void {
            if (!isDevShortcut(event)) return;

            event.preventDefault();
            setEnabled(!enabled);
        }

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [enabled, setEnabled]);
}
