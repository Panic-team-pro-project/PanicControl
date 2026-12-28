import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { tabStorage } from '../devMode';
import type { DialogRef, OverlayDrag, Place, Point, Size } from './overlay.types';
import {
    clampPosition,
    dialogPlace,
    keyboardMove,
    readPosition,
    screenSize,
    storePosition,
} from './overlayPosition';
import { useKeepOnScreen } from './useKeepOnScreen';

interface Drag {
    pointerId: number;
    offsetX: number;
    offsetY: number;
    size: Size;
}

export function useOverlayDrag(dialogRef: DialogRef, open: boolean): OverlayDrag {
    const drag = useRef<Drag | null>(null);
    const [position, setPosition] = useState<Point | null>(() => readPosition(tabStorage()));

    useEffect(() => {
        if (position) storePosition(tabStorage(), position);
    }, [position]);

    useKeepOnScreen(dialogRef, open, setPosition);

    const currentPlace = (): Place | null => dialogPlace(dialogRef.current);

    function onPointerDown(event: PointerEvent<HTMLElement>): void {
        const place = currentPlace();
        if (event.button !== 0 || (event.target as HTMLElement).closest('.devtools-close')) return;
        if (!place) return;

        drag.current = {
            pointerId: event.pointerId,
            offsetX: event.clientX - place.point.x,
            offsetY: event.clientY - place.point.y,
            size: place.size,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
    }

    function onPointerMove(event: PointerEvent<HTMLElement>): void {
        const current = drag.current;
        if (!current || current.pointerId !== event.pointerId) return;

        const point = { x: event.clientX - current.offsetX, y: event.clientY - current.offsetY };
        setPosition(clampPosition(point, current.size, screenSize()));
    }

    function onPointerEnd(event: PointerEvent<HTMLElement>): void {
        if (drag.current?.pointerId !== event.pointerId) return;

        drag.current = null;
        event.currentTarget.releasePointerCapture(event.pointerId);
    }

    function onHandleKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
        const place = currentPlace();
        const next = place && keyboardMove(event.key, place.point, event.shiftKey ? 60 : 20);
        if (!place || !next) return;

        event.preventDefault();
        setPosition(clampPosition(next, place.size, screenSize()));
    }

    return {
        position,
        headerHandlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp: onPointerEnd,
            onPointerCancel: onPointerEnd,
        },
        onHandleKeyDown,
    };
}
