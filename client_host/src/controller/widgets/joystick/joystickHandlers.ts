import { createRateLimiter } from '../../logic/rateLimiter';
import type { AnySdk, JoystickHandlers, JoystickMove } from '../../logic/controllerRegistry.types';

export const joystickSendIntervalMs = 50;

const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value));

export function createJoystickHandlers(
    id: string,
    sdk: Pick<AnySdk, 'sendAction'>,
): JoystickHandlers {
    let moved = false;
    const moves = createRateLimiter(({ x, y, force, direction }: JoystickMove) => {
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
    }, joystickSendIntervalMs);
    const center = (): void => sdk.sendAction('joystick', { id, x: 0, y: 0, force: 0 });

    return {
        onMove: (data) => moves.push(data),
        onRelease: () => {
            moves.restart();
            moved = false;
            center();
        },
        stop: () => {
            moves.cancel();
            if (moved) {
                moved = false;
                center();
            }
        },
        onAction: () => sdk.sendAction('joystick', { id, action: true }),
    };
}
