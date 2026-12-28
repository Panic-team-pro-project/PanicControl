import type { KeyboardEvent, PointerEvent, RefObject } from 'react';

export interface Point {
    x: number;
    y: number;
}

export interface Size {
    width: number;
    height: number;
}

export interface Place {
    point: Point;
    size: Size;
}

export interface PopOut {
    win: Window;
    container: HTMLElement;
}

export interface PopOutWindow {
    popOut: PopOut | null;
    blocked: boolean;
    open: () => void;
    close: () => void;
}

export type DevTabId = 'simulator' | 'log' | 'latency';

export interface OverlayDrag {
    position: Point | null;
    headerHandlers: {
        onPointerDown: (event: PointerEvent<HTMLElement>) => void;
        onPointerMove: (event: PointerEvent<HTMLElement>) => void;
        onPointerUp: (event: PointerEvent<HTMLElement>) => void;
        onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
    };
    onHandleKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

export type DialogRef = RefObject<HTMLDialogElement | null>;
