import { useEffect, useMemo } from 'react';
import type { ReactNode } from 'react';
import type { ControllerComponentSpec, ControllerComponentType, ControllerSDK } from 'sdk';
import { ButtonControl } from '../components/controller/ButtonControl';
import { DpadControl } from '../components/controller/DpadControl';
import { FreeTouchControls } from '../components/controller/FreeTouchControls';
import { GyroVibrationControls } from '../components/controller/GyroVibrationControls';
import { GameControls } from '../components/controller/JoystickButtons';
import { MultipleChoiceControls } from '../components/controller/MultipleChoiceControls';
import { TextAnswerControls } from '../components/controller/TextAnswerControls';

type SpecOf<T extends ControllerComponentType> = Extract<ControllerComponentSpec, { type: T }>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySdk = ControllerSDK<any, any>;

interface RenderArgs<T extends ControllerComponentType> {
    spec: SpecOf<T>;
    sdk: AnySdk;
    disabled: boolean;
}

const DEFAULT_TEXT_MAX_LENGTH = 100;
const JOYSTICK_SEND_INTERVAL_MS = 50;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface JoystickMove {
    x: number;
    y: number;
    force: number;
    direction?: string;
}

function createJoystickHandlers(id: string, sdk: AnySdk) {
    let lastSent = 0;
    let pending: JoystickMove | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let moved = false;

    const cancel = () => {
        if (timer !== null) {
            clearTimeout(timer);
        }

        timer = null;
        pending = null;
    };

    const flush = () => {
        timer = null;
        if (!pending) {
            return;
        }

        const { x, y, force, direction } = pending;
        pending = null;
        lastSent = Date.now();
        const cx = clamp(x, -1, 1);
        const cy = clamp(y, -1, 1);
        moved = cx !== 0 || cy !== 0;
        sdk.sendAction('joystick', {
            id,
            x: cx,
            y: cy,
            force: Math.max(0, force),
            ...(direction === undefined ? {} : { direction }),
        });
    };

    return {
        onMove: (data: JoystickMove) => {
            pending = data;
            const wait = JOYSTICK_SEND_INTERVAL_MS - (Date.now() - lastSent);

            if (wait <= 0) {
                cancel();
                pending = data;
                flush();
            } else {
                timer ??= setTimeout(flush, wait);
            }
        },
        onRelease: () => {
            cancel();
            moved = false;
            lastSent = Date.now();
            sdk.sendAction('joystick', { id, x: 0, y: 0, force: 0 });
        },
        stop: () => {
            cancel();
            if (!moved) {
                return;
            }

            moved = false;
            sdk.sendAction('joystick', { id, x: 0, y: 0, force: 0 });
        },
        onAction: () => sdk.sendAction('joystick', { id, action: true }),
    };
}

// eslint-disable-next-line react-refresh/only-export-components
function JoystickEntry({ spec, sdk, disabled }: RenderArgs<'joystick'>) {
    const { stop, ...handlers } = useMemo(
        () => createJoystickHandlers(spec.id, sdk),
        [spec.id, sdk],
    );

    useEffect(() => {
        if (disabled) stop();
    }, [disabled, stop]);

    useEffect(() => stop, [stop]);

    return <GameControls {...handlers} disabled={disabled} />;
}

export const CONTROLLER_REGISTRY: {
    [T in ControllerComponentType]: (args: RenderArgs<T>) => ReactNode;
} = {
    button: ({ spec, sdk, disabled }) => (
        <ButtonControl
            spec={spec}
            onAction={(data) => sdk.sendAction('button', data)}
            disabled={disabled}
        />
    ),
    dpad: ({ spec, sdk, disabled }) => (
        <DpadControl
            spec={spec}
            onAction={(data) => sdk.sendAction('dpad', data)}
            disabled={disabled}
        />
    ),
    joystick: ({ spec, sdk, disabled }) => (
        <JoystickEntry spec={spec} sdk={sdk} disabled={disabled} />
    ),
    text: ({ spec, sdk, disabled }) => (
        <TextAnswerControls
            id={spec.id}
            question={spec.question}
            characterLimit={spec.maxLength ?? DEFAULT_TEXT_MAX_LENGTH}
            sdk={sdk}
            disabled={disabled}
        />
    ),
    choice: ({ spec, sdk, disabled }) => (
        <MultipleChoiceControls
            id={spec.id}
            question={spec.question}
            options={spec.options}
            sdk={sdk}
            disabled={disabled}
        />
    ),
    touch: ({ spec, sdk, disabled }) => (
        <FreeTouchControls
            id={spec.id}
            {...(spec.label === undefined ? {} : { question: spec.label })}
            sdk={sdk}
            disabled={disabled}
        />
    ),
    motion: ({ spec, sdk, disabled }) => (
        <GyroVibrationControls id={spec.id} sdk={sdk} disabled={disabled} />
    ),
};

export function renderControllerComponent(
    spec: ControllerComponentSpec,
    sdk: ControllerSDK,
    disabled = false,
) {
    const render = CONTROLLER_REGISTRY[spec.type] as (
        args: RenderArgs<ControllerComponentType>,
    ) => ReactNode;

    return render({ spec, sdk, disabled });
}
