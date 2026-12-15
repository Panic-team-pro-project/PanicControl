import type { JSX } from 'react';
import { useEffect, useMemo } from 'react';
import { GameControls } from './JoystickButtons';
import type { RenderArgs } from '../../logic/controllerRegistry.types';
import { createJoystickHandlers } from './joystickHandlers';

export default function JoystickEntry({
    spec,
    sdk,
    disabled,
}: RenderArgs<'joystick'>): JSX.Element {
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
