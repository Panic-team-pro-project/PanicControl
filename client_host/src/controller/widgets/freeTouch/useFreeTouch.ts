import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { PointerEvent } from 'react';
import { createRateLimiter } from '../../logic/rateLimiter';
import type { FreeTouch, TouchData, TouchPoint, TouchSdk } from './freeTouch.types';
import { mergeMoves, stillTouch, touchIntervalMs, zonePosition } from './touchZone';
import { useTouchTrail } from './useTouchTrail';

type ZoneEvent = PointerEvent<HTMLDivElement>;

const pointOf = (event: ZoneEvent): TouchPoint =>
    zonePosition(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect());

export function useFreeTouch(sdk: TouchSdk, id: string, disabled: boolean): FreeTouch {
    const view = useTouchTrail();
    const { end } = view;
    const activePointer = useRef<number | null>(null);
    const lastPosition = useRef<TouchPoint>({ x: 0, y: 0 });

    const moves = useMemo(() => {
        const send = (data: TouchData): void => sdk.sendAction('touch', { id, ...data });
        return createRateLimiter(send, touchIntervalMs, mergeMoves);
    }, [sdk, id]);

    const finishTouch = useCallback(() => {
        if (activePointer.current === null) return;

        moves.cancel();
        sdk.sendAction('touch', { id, ...stillTouch(lastPosition.current, false) });
        activePointer.current = null;
        end();
    }, [sdk, id, moves, end]);

    useEndOnLeave(finishTouch, disabled);

    function onPointerDown(event: ZoneEvent): void {
        if (disabled || activePointer.current !== null) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;

        event.preventDefault();
        activePointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        const point = pointOf(event);
        lastPosition.current = point;
        view.start(point);
        sdk.sendAction('touch', { id, ...stillTouch(point, true) });
    }

    function onPointerMove(event: ZoneEvent): void {
        if (disabled || activePointer.current !== event.pointerId) return;

        event.preventDefault();
        const point = pointOf(event);
        const deltaX = point.x - lastPosition.current.x;
        const deltaY = point.y - lastPosition.current.y;
        lastPosition.current = point;
        view.move(point);
        moves.push({ ...point, deltaX, deltaY, active: true });
    }

    function onPointerUp(event: ZoneEvent): void {
        if (activePointer.current !== event.pointerId) return;

        event.preventDefault();
        lastPosition.current = pointOf(event);
        view.setPosition(lastPosition.current);
        finishTouch();
    }

    function onPointerLost(event: ZoneEvent): void {
        if (activePointer.current === event.pointerId) {
            finishTouch();
        }
    }

    return {
        ...view,
        handlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onPointerCancel: onPointerLost,
            onLostPointerCapture: onPointerLost,
        },
    };
}

function useEndOnLeave(finishTouch: () => void, disabled: boolean): void {
    useEffect(() => {
        const handleVisibility = (): void => {
            if (document.visibilityState === 'hidden') {
                finishTouch();
            }
        };

        window.addEventListener('blur', finishTouch);
        document.addEventListener('visibilitychange', handleVisibility);
        return () => {
            window.removeEventListener('blur', finishTouch);
            document.removeEventListener('visibilitychange', handleVisibility);
            finishTouch();
        };
    }, [finishTouch]);

    useEffect(() => {
        if (disabled) finishTouch();
    }, [disabled, finishTouch]);
}
