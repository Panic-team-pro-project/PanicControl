import type { Direction } from './controllerLayout.js';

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

export type ControllerActionCheck = 'valid' | 'invalid' | 'custom';
