import type { ControllerComponentSpec, ControllerComponentType, ControllerSDK } from 'sdk';

export type SpecOf<T extends ControllerComponentType> = Extract<
    ControllerComponentSpec,
    { type: T }
>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnySdk = ControllerSDK<any, any>;

export interface RenderArgs<T extends ControllerComponentType> {
    spec: SpecOf<T>;
    sdk: AnySdk;
    disabled: boolean;
}

export interface JoystickMove {
    x: number;
    y: number;
    force: number;
    direction?: string;
}

export interface JoystickHandlers {
    onMove: (data: JoystickMove) => void;
    onRelease: () => void;
    stop: () => void;
    onAction: () => void;
}
