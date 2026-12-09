import { DIRECTIONS } from './gameManifest.js';
import type { Direction } from './gameManifest.js';

export const LAYOUT_COMPONENT_TYPES = [
    'button',
    'dpad',
    'joystick',
    'text',
    'choice',
    'touch',
    'motion',
] as const;

export type ControllerComponentType = (typeof LAYOUT_COMPONENT_TYPES)[number];

export type ButtonSpec = { type: 'button'; id: string; label: string };
export type DpadSpec = { type: 'dpad'; id: string; label?: string };
export type JoystickSpec = { type: 'joystick'; id: string; label?: string };
export type TouchSpec = { type: 'touch'; id: string; label?: string };
export type MotionSpec = { type: 'motion'; id: string; label?: string };
export type TextSpec = { type: 'text'; id: string; question: string; maxLength?: number };
export type ChoiceSpec = { type: 'choice'; id: string; question: string; options: string[] };

export type ControllerComponentSpec =
    ButtonSpec | DpadSpec | JoystickSpec | TouchSpec | MotionSpec | TextSpec | ChoiceSpec;

export type ControllerLayout = { components: ControllerComponentSpec[] };

export const LAYOUT_LIMITS = {
    maxComponents: 8,
    idPattern: /^[A-Za-z0-9_-]{1,32}$/,
    labelMax: 24,
    questionMax: 120,
    optionMax: 40,
    minOptions: 2,
    maxOptions: 6,
    textMaxLength: 200,
    textDefaultMaxLength: 100,
} as const;

export type SensorValues = { x: number | null; y: number | null; z: number | null };

export type ControllerActionMap = {
    button: { id: string };
    dpad: { id: string; direction: Direction };
    joystick:
        | { id: string; x: number; y: number; force: number; direction?: string }
        | { id: string; action: true };
    text: { id: string; answer: string };
    choice: { id: string; answer: string };
    touch: { id: string; x: number; y: number; deltaX: number; deltaY: number; active: boolean };
    motion: {
        id: string;
        acceleration: SensorValues;
        rotation: SensorValues;
        orientation: SensorValues;
    };
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseText(value: unknown, max: number): string | null {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();

    return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
}

function parseComponent(input: unknown): ControllerComponentSpec | null {
    if (!isPlainObject(input)) {
        return null;
    }
    const { type, id } = input;
    if (typeof type !== 'string' || !isControllerComponentType(type)) {
        return null;
    }
    if (typeof id !== 'string' || !LAYOUT_LIMITS.idPattern.test(id)) {
        return null;
    }

    switch (type) {
        case 'button': {
            const label = parseText(input.label, LAYOUT_LIMITS.labelMax);

            return label === null ? null : { type, id, label };
        }
        case 'dpad':
        case 'joystick':
        case 'touch':
        case 'motion': {
            if (input.label === undefined) {
                return { type, id };
            }
            const label = parseText(input.label, LAYOUT_LIMITS.labelMax);

            return label === null ? null : { type, id, label };
        }
        case 'text': {
            const question = parseText(input.question, LAYOUT_LIMITS.questionMax);
            if (question === null) {
                return null;
            }
            if (input.maxLength === undefined) {
                return { type, id, question };
            }
            const { maxLength } = input;
            if (
                typeof maxLength !== 'number' ||
                !Number.isInteger(maxLength) ||
                maxLength < 1 ||
                maxLength > LAYOUT_LIMITS.textMaxLength
            ) {
                return null;
            }

            return { type, id, question, maxLength };
        }
        case 'choice': {
            const question = parseText(input.question, LAYOUT_LIMITS.questionMax);
            const { options } = input;
            if (
                question === null ||
                !Array.isArray(options) ||
                options.length < LAYOUT_LIMITS.minOptions ||
                options.length > LAYOUT_LIMITS.maxOptions
            ) {
                return null;
            }
            const parsed: string[] = [];
            for (const option of options as unknown[]) {
                const text = parseText(option, LAYOUT_LIMITS.optionMax);
                if (text === null) {
                    return null;
                }
                parsed.push(text);
            }

            return { type, id, question, options: parsed };
        }
    }
}

export function parseControllerLayout(input: unknown): ControllerLayout | null {
    if (!isPlainObject(input)) {
        return null;
    }
    const { components } = input;
    if (
        !Array.isArray(components) ||
        components.length < 1 ||
        components.length > LAYOUT_LIMITS.maxComponents
    ) {
        return null;
    }

    const parsed: ControllerComponentSpec[] = [];
    const ids = new Set<string>();
    for (const raw of components as unknown[]) {
        const component = parseComponent(raw);
        if (!component || ids.has(component.id)) {
            return null;
        }
        ids.add(component.id);
        parsed.push(component);
    }

    return { components: parsed };
}

export function isControllerComponentType(type: string): type is ControllerComponentType {
    return (LAYOUT_COMPONENT_TYPES as readonly string[]).includes(type);
}

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isInRange(value: unknown, min: number, max: number): boolean {
    return isFiniteNumber(value) && value >= min && value <= max;
}

function isSensorValues(value: unknown): boolean {
    return (
        isPlainObject(value) &&
        [value.x, value.y, value.z].every((axis) => axis === null || isFiniteNumber(axis))
    );
}

const JOYSTICK_DIRECTION_MAX = 16;

function isValidForSpec(spec: ControllerComponentSpec, data: Record<string, unknown>): boolean {
    switch (spec.type) {
        case 'button':
            return true;
        case 'dpad':
            return (DIRECTIONS as readonly unknown[]).includes(data.direction);
        case 'joystick':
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
                        data.direction.length <= JOYSTICK_DIRECTION_MAX))
            );
        case 'text': {
            const max = spec.maxLength ?? LAYOUT_LIMITS.textDefaultMaxLength;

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
): 'valid' | 'invalid' | 'custom' {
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
