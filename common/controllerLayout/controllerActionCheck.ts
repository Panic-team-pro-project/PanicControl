import { directions, isControllerComponentType, layoutLimits } from './controllerLayout.js';
import type {
    ControllerActionCheck,
    ControllerComponentSpec,
    ControllerLayout,
} from './controllerLayout.types.js';
import { isFiniteNumber, isInRange, isPlainObject } from '../validation/index.js';

function isSensorValues(value: unknown): boolean {
    return (
        isPlainObject(value) &&
        [value.x, value.y, value.z].every((axis) => axis === null || isFiniteNumber(axis))
    );
}

function isValidJoystick(data: Record<string, unknown>): boolean {
    if (data.action !== undefined) {
        return data.action === true;
    }

    return (
        isInRange(data.x, -1, 1) &&
        isInRange(data.y, -1, 1) &&
        isFiniteNumber(data.force) &&
        data.force >= 0 &&
        (data.direction === undefined ||
            (typeof data.direction === 'string' &&
                data.direction.length <= layoutLimits.joystickDirectionMax))
    );
}

function isValidForSpec(spec: ControllerComponentSpec, data: Record<string, unknown>): boolean {
    switch (spec.type) {
        case 'button':
            return true;
        case 'dpad':
            return (directions as readonly unknown[]).includes(data.direction);
        case 'joystick':
            return isValidJoystick(data);
        case 'text': {
            const max = spec.maxLength ?? layoutLimits.textDefaultMaxLength;

            return (
                typeof data.answer === 'string' &&
                data.answer.trim().length >= 1 &&
                data.answer.length <= max
            );
        }
        case 'choice':
            return typeof data.answer === 'string' && spec.options.includes(data.answer);
        case 'touch':
            return (
                isInRange(data.x, 0, 1) &&
                isInRange(data.y, 0, 1) &&
                isFiniteNumber(data.deltaX) &&
                isFiniteNumber(data.deltaY) &&
                typeof data.active === 'boolean'
            );
        case 'motion':
            return (
                isSensorValues(data.acceleration) &&
                isSensorValues(data.rotation) &&
                isSensorValues(data.orientation)
            );
    }
}

export function checkControllerAction(
    layout: ControllerLayout | null,
    type: string,
    data: unknown,
): ControllerActionCheck {
    if (!isControllerComponentType(type)) {
        return 'custom';
    }
    if (!layout || !isPlainObject(data) || typeof data.id !== 'string') {
        return 'invalid';
    }
    const spec = layout.components.find((component) => component.id === data.id);
    if (!spec || spec.type !== type) {
        return 'invalid';
    }

    return isValidForSpec(spec, data) ? 'valid' : 'invalid';
}
