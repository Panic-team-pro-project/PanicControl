import { useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { DialogRef, Point } from './overlay.types';
import { clampPosition, screenSize } from './overlayPosition';

export function useKeepOnScreen(
    dialogRef: DialogRef,
    open: boolean,
    setPosition: Dispatch<SetStateAction<Point | null>>,
): void {
    useEffect(() => {
        if (!open) return;

        function keepInside(): void {
            const size = dialogRef.current?.getBoundingClientRect();
            if (size) {
                setPosition((current) => current && clampPosition(current, size, screenSize()));
            }
        }

        const frame = requestAnimationFrame(keepInside);
        window.addEventListener('resize', keepInside);
        return () => {
            cancelAnimationFrame(frame);
            window.removeEventListener('resize', keepInside);
        };
    }, [open, dialogRef, setPosition]);
}
