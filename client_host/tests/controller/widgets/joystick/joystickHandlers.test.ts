import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createJoystickHandlers } from '../../../../src/controller/widgets/joystick/joystickHandlers';

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
});

afterEach(() => {
    vi.useRealTimers();
});

function setup() {
    const sendAction = vi.fn();
    return { sendAction, handlers: createJoystickHandlers('stick', { sendAction }) };
}

describe('createJoystickHandlers', () => {
    it('clamps the move and drops a negative force', () => {
        const { sendAction, handlers } = setup();

        handlers.onMove({ x: 2, y: -3, force: -1, direction: 'up' });

        expect(sendAction).toHaveBeenCalledWith('joystick', {
            id: 'stick',
            x: 1,
            y: -1,
            force: 0,
            direction: 'up',
        });
    });

    it('sends the latest move after the interval', () => {
        const { sendAction, handlers } = setup();

        handlers.onMove({ x: 0.1, y: 0, force: 1 });
        handlers.onMove({ x: 0.2, y: 0, force: 1 });
        handlers.onMove({ x: 0.3, y: 0, force: 1 });
        vi.advanceTimersByTime(50);

        expect(sendAction).toHaveBeenCalledTimes(2);
        expect(sendAction).toHaveBeenLastCalledWith('joystick', {
            id: 'stick',
            x: 0.3,
            y: 0,
            force: 1,
        });
    });

    it('re-centres on release and drops the waiting move', () => {
        const { sendAction, handlers } = setup();

        handlers.onMove({ x: 0.5, y: 0, force: 1 });
        handlers.onMove({ x: 0.6, y: 0, force: 1 });
        handlers.onRelease();
        vi.advanceTimersByTime(100);

        expect(sendAction).toHaveBeenLastCalledWith('joystick', {
            id: 'stick',
            x: 0,
            y: 0,
            force: 0,
        });
        expect(sendAction).toHaveBeenCalledTimes(2);
    });

    it('re-centres on stop only when the stick was off-centre', () => {
        const { sendAction, handlers } = setup();

        handlers.stop();
        expect(sendAction).not.toHaveBeenCalled();

        handlers.onMove({ x: 0.5, y: 0, force: 1 });
        handlers.stop();
        expect(sendAction).toHaveBeenLastCalledWith('joystick', {
            id: 'stick',
            x: 0,
            y: 0,
            force: 0,
        });
    });
});
