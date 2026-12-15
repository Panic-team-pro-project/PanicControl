import type { TouchData, TouchPoint } from './freeTouch.types';

export const touchIntervalMs = 50;

export const trailLength = 16;

export function zonePosition(clientX: number, clientY: number, rect: DOMRect): TouchPoint {
    return {
        x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
        y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
}

export function mergeMoves(queued: TouchData, next: TouchData): TouchData {
    return { ...next, deltaX: queued.deltaX + next.deltaX, deltaY: queued.deltaY + next.deltaY };
}

export function stillTouch(point: TouchPoint, active: boolean): TouchData {
    return { ...point, deltaX: 0, deltaY: 0, active };
}
