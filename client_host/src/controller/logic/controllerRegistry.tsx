import type { ReactNode } from 'react';
import type { ControllerComponentSpec, ControllerComponentType, ControllerSDK } from 'sdk';
import { ButtonControl } from '../widgets/button/ButtonControl';
import { DpadControl } from '../widgets/dpad/DpadControl';
import { FreeTouchControls } from '../widgets/freeTouch/FreeTouchControls';
import { GyroVibrationControls } from '../widgets/gyro/GyroVibrationControls';
import { MultipleChoiceControls } from '../widgets/choice/MultipleChoiceControls';
import { TextAnswerControls } from '../widgets/text/TextAnswerControls';
import type { RenderArgs } from './controllerRegistry.types';
import JoystickEntry from '../widgets/joystick/JoystickEntry';

const defaultTextMaxLength = 100;

export const componentRegistry: {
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
            characterLimit={spec.maxLength ?? defaultTextMaxLength}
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
): ReactNode {
    const render = componentRegistry[spec.type] as (
        args: RenderArgs<ControllerComponentType>,
    ) => ReactNode;

    return render({ spec, sdk, disabled });
}
