export const layoutComponentTypes = [
    'button',
    'dpad',
    'joystick',
    'text',
    'choice',
    'touch',
    'motion',
] as const;

export type ControllerComponentType = (typeof layoutComponentTypes)[number];

export const directions = ['up', 'down', 'left', 'right'] as const;

export type Direction = (typeof directions)[number];

export const layoutLimits = {
    maxComponents: 8,
    idPattern: /^[A-Za-z0-9_-]{1,32}$/,
    labelMax: 24,
    questionMax: 120,
    optionMax: 40,
    minOptions: 2,
    maxOptions: 6,
    textMaxLength: 200,
    textDefaultMaxLength: 100,
    joystickDirectionMax: 16,
} as const;

export function isControllerComponentType(type: string): type is ControllerComponentType {
    return (layoutComponentTypes as readonly string[]).includes(type);
}
