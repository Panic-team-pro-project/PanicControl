import type { Place, Point, Size } from './overlay.types';

export const screenMargin = 8;

export const positionKey = 'panic_control_dev_overlay_position';

export function clampPosition(position: Point, overlay: Size, screen: Size): Point {
    const maxX = Math.max(screenMargin, screen.width - overlay.width - screenMargin);
    const maxY = Math.max(screenMargin, screen.height - overlay.height - screenMargin);

    return {
        x: Math.round(Math.min(Math.max(position.x, screenMargin), maxX)),
        y: Math.round(Math.min(Math.max(position.y, screenMargin), maxY)),
    };
}

export function keyboardMove(key: string, position: Point, step = 20): Point | null {
    switch (key) {
        case 'ArrowLeft':
            return { x: position.x - step, y: position.y };
        case 'ArrowRight':
            return { x: position.x + step, y: position.y };
        case 'ArrowUp':
            return { x: position.x, y: position.y - step };
        case 'ArrowDown':
            return { x: position.x, y: position.y + step };
        default:
            return null;
    }
}

export function readPosition(storage: Pick<Storage, 'getItem'> | null): Point | null {
    try {
        const value: unknown = JSON.parse(storage?.getItem(positionKey) ?? 'null');
        if (
            typeof value === 'object' &&
            value !== null &&
            Number.isFinite((value as Point).x) &&
            Number.isFinite((value as Point).y)
        ) {
            return { x: (value as Point).x, y: (value as Point).y };
        }
    } catch {
        // Use the default place
    }
    return null;
}

export function storePosition(storage: Pick<Storage, 'setItem'> | null, position: Point): void {
    try {
        storage?.setItem(positionKey, JSON.stringify(position));
    } catch {
        // The overlay still moves, its place is just not remembered
    }
}

export function dialogPlace(element: Element | null): Place | null {
    const rect = element?.getBoundingClientRect();
    if (!rect) {
        return null;
    }

    return {
        point: { x: rect.left, y: rect.top },
        size: { width: rect.width, height: rect.height },
    };
}

export function screenSize(): Size {
    return { width: window.innerWidth, height: window.innerHeight };
}
