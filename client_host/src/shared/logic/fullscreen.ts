import { useEffect, useState } from 'react';

export function useFullscreen(): boolean {
    const [fullscreen, setFullscreen] = useState(!!document.fullscreenElement);

    useEffect(() => {
        const handleChange = (): void => setFullscreen(!!document.fullscreenElement);
        document.addEventListener('fullscreenchange', handleChange);
        return () => document.removeEventListener('fullscreenchange', handleChange);
    }, []);

    return fullscreen;
}

export function enterFullscreen(): Promise<unknown> {
    return document.documentElement.requestFullscreen?.().catch(() => null) ?? Promise.resolve();
}

export async function exitFullscreen(): Promise<void> {
    if (document.fullscreenElement) {
        await document.exitFullscreen().catch(() => {});
    }
}
