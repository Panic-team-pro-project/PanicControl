import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { PointerEvent, RefObject } from 'react';
import { createRateLimiter } from '../../logic/rateLimiter';
import type { MotionSdk, TiltPadHandlers } from './gyro.types';
import { emptyValues, motionIntervalMs, padAngle } from './sensors';

interface Tilt {
    beta: number;
    gamma: number;
}

export function useTiltPad(
    sdk: MotionSdk,
    id: string,
    disabled: boolean,
    padVisible: boolean,
    padVisibleRef: RefObject<boolean>,
): TiltPadHandlers {
    const dragging = useRef(false);

    const sendTilt = useCallback(
        ({ beta, gamma }: Tilt) => {
            sdk.sendAction('motion', {
                id,
                acceleration: { ...emptyValues },
                rotation: { ...emptyValues },
                orientation: { x: 0, y: beta, z: gamma },
            });
        },
        [sdk, id],
    );

    const limiter = useMemo(() => createRateLimiter(sendTilt, motionIntervalMs), [sendTilt]);
    useEffect(() => () => limiter.cancel(), [limiter]);

    useEffect(() => {
        if ((padVisible && !disabled) || !dragging.current) {
            return;
        }

        limiter.cancel();
        dragging.current = false;
        sendTilt({ beta: 0, gamma: 0 });
    }, [padVisible, disabled, sendTilt, limiter]);

    function onPointerMove(event: PointerEvent<HTMLDivElement>): void {
        if (disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        dragging.current = true;
        const rect = event.currentTarget.getBoundingClientRect();
        if (padVisibleRef.current) {
            limiter.push({
                beta: padAngle(event.clientY - rect.top, rect.height),
                gamma: padAngle(event.clientX - rect.left, rect.width),
            });
        }
    }

    function onPointerEnd(event: PointerEvent<HTMLDivElement>): void {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        limiter.restart();
        dragging.current = false;
        if (!disabled) {
            sendTilt({ beta: 0, gamma: 0 });
        }
    }

    return {
        onPointerDown(event) {
            event.currentTarget.setPointerCapture(event.pointerId);
            onPointerMove(event);
        },
        onPointerMove,
        onPointerUp: onPointerEnd,
        onPointerCancel: onPointerEnd,
    };
}
