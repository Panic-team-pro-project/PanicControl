import { isControllerComponentType, layoutLimits } from './controllerLayout.js';
import type {
    ChoiceSpec,
    ControllerComponentSpec,
    ControllerLayout,
    TextSpec,
} from './controllerLayout.types.js';
import { isPlainObject } from '../validation/index.js';

function parseText(value: unknown, max: number): string | null {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();

    return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
}

function parseTextSpec(id: string, input: Record<string, unknown>): TextSpec | null {
    const question = parseText(input.question, layoutLimits.questionMax);
    if (question === null) {
        return null;
    }
    if (input.maxLength === undefined) {
        return { type: 'text', id, question };
    }
    const { maxLength } = input;
    if (
        typeof maxLength !== 'number' ||
        !Number.isInteger(maxLength) ||
        maxLength < 1 ||
        maxLength > layoutLimits.textMaxLength
    ) {
        return null;
    }

    return { type: 'text', id, question, maxLength };
}

function parseChoiceSpec(id: string, input: Record<string, unknown>): ChoiceSpec | null {
    const question = parseText(input.question, layoutLimits.questionMax);
    const { options } = input;
    if (
        question === null ||
        !Array.isArray(options) ||
        options.length < layoutLimits.minOptions ||
        options.length > layoutLimits.maxOptions
    ) {
        return null;
    }
    const parsed: string[] = [];
    for (const option of options as unknown[]) {
        const text = parseText(option, layoutLimits.optionMax);
        if (text === null) {
            return null;
        }
        parsed.push(text);
    }

    return { type: 'choice', id, question, options: parsed };
}

function parseComponent(input: unknown): ControllerComponentSpec | null {
    if (!isPlainObject(input)) {
        return null;
    }
    const { type, id } = input;
    if (typeof type !== 'string' || !isControllerComponentType(type)) {
        return null;
    }
    if (typeof id !== 'string' || !layoutLimits.idPattern.test(id)) {
        return null;
    }

    switch (type) {
        case 'button': {
            const label = parseText(input.label, layoutLimits.labelMax);

            return label === null ? null : { type, id, label };
        }
        case 'dpad':
        case 'joystick':
        case 'touch':
        case 'motion': {
            if (input.label === undefined) {
                return { type, id };
            }
            const label = parseText(input.label, layoutLimits.labelMax);

            return label === null ? null : { type, id, label };
        }
        case 'text':
            return parseTextSpec(id, input);
        case 'choice':
            return parseChoiceSpec(id, input);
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
        components.length > layoutLimits.maxComponents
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
