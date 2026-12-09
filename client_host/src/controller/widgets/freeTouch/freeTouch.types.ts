import type { PointerEvent } from 'react';
import type { ControllerSDK } from 'sdk';

export interface TouchPoint {
    x: number;
    y: number;
}

export interface TouchData extends TouchPoint {
    deltaX: number;
    deltaY: number;
    active: boolean;
}

export type TouchSdk = ControllerSDK<{ touch: TouchData & { id: string } }>;

type ZoneEvent = PointerEvent<HTMLDivElement>;

export interface FreeTouch {
    active: boolean;
    position: TouchPoint;
    trail: TouchPoint[];
    handlers: {
        onPointerDown: (event: ZoneEvent) => void;
        onPointerMove: (event: ZoneEvent) => void;
        onPointerUp: (event: ZoneEvent) => void;
        onPointerCancel: (event: ZoneEvent) => void;
        onLostPointerCapture: (event: ZoneEvent) => void;
    };
}

export interface TouchTrail {
    active: boolean;
    position: TouchPoint;
    trail: TouchPoint[];
    start: (point: TouchPoint) => void;
    move: (point: TouchPoint) => void;
    end: () => void;
    setPosition: (point: TouchPoint) => void;
}
