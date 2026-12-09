import { describe, expect, it } from 'vitest';
import {
    LAYOUT_COMPONENT_TYPES,
    checkControllerAction,
    isControllerComponentType,
    parseControllerLayout,
    type ControllerLayout,
} from '../controllerLayout.js';

const layout: ControllerLayout = {
    components: [
        { type: 'button', id: 'fire', label: 'Fire' },
        { type: 'dpad', id: 'pad' },
        { type: 'joystick', id: 'stick' },
        { type: 'text', id: 'name', question: 'Your name?' },
        { type: 'text', id: 'short', question: 'Word?', maxLength: 5 },
        { type: 'choice', id: 'pick', question: 'Pick', options: ['a', 'b', 'c'] },
        { type: 'touch', id: 'zone' },
        { type: 'motion', id: 'tilt' },
    ],
};

describe('parseControllerLayout', () => {
    it('accepts every component type', () => {
        expect(parseControllerLayout(layout)).toEqual(layout);
    });

    it('accepts optional labels on dpad, joystick, touch and motion', () => {
        const input = {
            components: [
                { type: 'dpad', id: 'a', label: 'Move' },
                { type: 'joystick', id: 'b', label: 'Aim' },
                { type: 'touch', id: 'c', label: 'Zone' },
                { type: 'motion', id: 'd', label: 'Tilt' },
            ],
        };

        expect(parseControllerLayout(input)).toEqual(input);
    });

    it('trims strings, drops unknown keys and returns a new object', () => {
        const input = {
            extra: 1,
            components: [
                { type: 'button', id: 'go', label: '  Go  ', color: 'red' },
                { type: 'choice', id: 'c', question: ' Q ', options: [' x ', 'y'], foo: true },
                { type: 'text', id: 't', question: 'Q', maxLength: 10 },
            ],
        };

        const parsed = parseControllerLayout(input);

        expect(parsed).toEqual({
            components: [
                { type: 'button', id: 'go', label: 'Go' },
                { type: 'choice', id: 'c', question: 'Q', options: ['x', 'y'] },
                { type: 'text', id: 't', question: 'Q', maxLength: 10 },
            ],
        });
        expect(parsed?.components[0]).not.toBe(input.components[0]);
    });

    it('keeps maxLength only when given', () => {
        const parsed = parseControllerLayout({
            components: [{ type: 'text', id: 't', question: 'Q' }],
        });

        expect(parsed?.components[0]).toEqual({ type: 'text', id: 't', question: 'Q' });
    });

    it('rejects non-objects and bad component lists', () => {
        expect(parseControllerLayout(null)).toBeNull();
        expect(parseControllerLayout('x')).toBeNull();
        expect(parseControllerLayout([])).toBeNull();
        expect(parseControllerLayout({})).toBeNull();
        expect(parseControllerLayout({ components: {} })).toBeNull();
        expect(parseControllerLayout({ components: [] })).toBeNull();
        expect(parseControllerLayout({ components: [null] })).toBeNull();
        const nine = Array.from({ length: 9 }, (_, i) => ({ type: 'dpad', id: `d${i}` }));
        expect(parseControllerLayout({ components: nine })).toBeNull();
        expect(parseControllerLayout({ components: nine.slice(0, 8) })).not.toBeNull();
    });

    it('rejects unknown types, including drawing', () => {
        expect(parseControllerLayout({ components: [{ type: 'drawing', id: 'a' }] })).toBeNull();
        expect(parseControllerLayout({ components: [{ type: 'nope', id: 'a' }] })).toBeNull();
        expect(parseControllerLayout({ components: [{ id: 'a' }] })).toBeNull();
    });

    it('rejects bad and duplicate ids', () => {
        const button = (id: unknown) => ({ components: [{ type: 'button', id, label: 'x' }] });

        expect(parseControllerLayout(button('has space'))).toBeNull();
        expect(parseControllerLayout(button(''))).toBeNull();
        expect(parseControllerLayout(button('a'.repeat(33)))).toBeNull();
        expect(parseControllerLayout(button(5))).toBeNull();
        expect(parseControllerLayout(button('a'.repeat(32)))).not.toBeNull();
        expect(
            parseControllerLayout({
                components: [
                    { type: 'button', id: 'a', label: 'x' },
                    { type: 'dpad', id: 'a' },
                ],
            }),
        ).toBeNull();
    });

    it('rejects empty or too long strings after trim', () => {
        const button = (label: unknown) => ({ components: [{ type: 'button', id: 'a', label }] });

        expect(parseControllerLayout(button('   '))).toBeNull();
        expect(parseControllerLayout(button(undefined))).toBeNull();
        expect(parseControllerLayout(button('x'.repeat(25)))).toBeNull();
        expect(parseControllerLayout(button(`  ${'x'.repeat(24)}  `))).not.toBeNull();
        expect(
            parseControllerLayout({ components: [{ type: 'dpad', id: 'a', label: ' ' }] }),
        ).toBeNull();
        expect(
            parseControllerLayout({
                components: [{ type: 'text', id: 'a', question: 'q'.repeat(121) }],
            }),
        ).toBeNull();
    });

    it('rejects bad choice options', () => {
        const choice = (options: unknown) => ({
            components: [{ type: 'choice', id: 'a', question: 'Q', options }],
        });

        expect(parseControllerLayout(choice(['one']))).toBeNull();
        expect(parseControllerLayout(choice(['1', '2', '3', '4', '5', '6', '7']))).toBeNull();
        expect(parseControllerLayout(choice(['1', '2', '3', '4', '5', '6']))).not.toBeNull();
        expect(parseControllerLayout(choice(['a', 2]))).toBeNull();
        expect(parseControllerLayout(choice(['a', ' ']))).toBeNull();
        expect(parseControllerLayout(choice(['a', 'x'.repeat(41)]))).toBeNull();
        expect(parseControllerLayout(choice('ab'))).toBeNull();
    });

    it('rejects a bad maxLength', () => {
        const text = (maxLength: unknown) => ({
            components: [{ type: 'text', id: 'a', question: 'Q', maxLength }],
        });

        expect(parseControllerLayout(text(1.5))).toBeNull();
        expect(parseControllerLayout(text('10'))).toBeNull();
        expect(parseControllerLayout(text(0))).toBeNull();
        expect(parseControllerLayout(text(201))).toBeNull();
        expect(parseControllerLayout(text(200))).not.toBeNull();
        expect(parseControllerLayout(text(1))).not.toBeNull();
    });
});

describe('isControllerComponentType', () => {
    it('knows the layout types only', () => {
        for (const type of LAYOUT_COMPONENT_TYPES)
            expect(isControllerComponentType(type)).toBe(true);
        expect(isControllerComponentType('drawing')).toBe(false);
        expect(isControllerComponentType('jump')).toBe(false);
    });
});

describe('checkControllerAction', () => {
    it('accepts valid actions for every type', () => {
        const check = (type: string, data: unknown) => checkControllerAction(layout, type, data);

        expect(check('button', { id: 'fire' })).toBe('valid');
        expect(check('dpad', { id: 'pad', direction: 'left' })).toBe('valid');
        expect(check('joystick', { id: 'stick', x: -1, y: 1, force: 2 })).toBe('valid');
        expect(check('joystick', { id: 'stick', action: true })).toBe('valid');
        expect(check('text', { id: 'name', answer: 'Mario' })).toBe('valid');
        expect(check('choice', { id: 'pick', answer: 'c' })).toBe('valid');
        expect(
            check('touch', { id: 'zone', x: 0, y: 1, deltaX: -5, deltaY: 3, active: true }),
        ).toBe('valid');
        expect(
            check('motion', {
                id: 'tilt',
                acceleration: { x: 0, y: 1, z: 2 },
                rotation: { x: null, y: null, z: null },
                orientation: { x: 1, y: 2, z: 3 },
            }),
        ).toBe('valid');
    });

    it('tolerates extra keys', () => {
        expect(checkControllerAction(layout, 'button', { id: 'fire', extra: 1 })).toBe('valid');
    });

    it('is custom for types outside the layout components', () => {
        expect(checkControllerAction(layout, 'jump', { x: 1 })).toBe('custom');
        expect(checkControllerAction(null, 'jump', undefined)).toBe('custom');
        expect(checkControllerAction(layout, 'drawing', {})).toBe('custom');
    });

    it('is invalid without a layout, a data object, a known id or the right type', () => {
        expect(checkControllerAction(null, 'button', { id: 'fire' })).toBe('invalid');
        expect(checkControllerAction(layout, 'button', undefined)).toBe('invalid');
        expect(checkControllerAction(layout, 'button', 'fire')).toBe('invalid');
        expect(checkControllerAction(layout, 'button', [])).toBe('invalid');
        expect(checkControllerAction(layout, 'button', { id: 5 })).toBe('invalid');
        expect(checkControllerAction(layout, 'button', { id: 'ghost' })).toBe('invalid');
        expect(checkControllerAction(layout, 'button', { id: 'pad' })).toBe('invalid');
    });

    it('checks dpad directions', () => {
        expect(checkControllerAction(layout, 'dpad', { id: 'pad', direction: 'up' })).toBe('valid');
        expect(checkControllerAction(layout, 'dpad', { id: 'pad', direction: 'diag' })).toBe(
            'invalid',
        );
        expect(checkControllerAction(layout, 'dpad', { id: 'pad' })).toBe('invalid');
    });

    it('checks joystick move ranges, force and direction', () => {
        const check = (extra: Record<string, unknown>) =>
            checkControllerAction(layout, 'joystick', {
                id: 'stick',
                x: 0,
                y: 0,
                force: 0,
                ...extra,
            });

        expect(check({})).toBe('valid');
        expect(check({ direction: 'up' })).toBe('valid');
        expect(check({ x: 1.01 })).toBe('invalid');
        expect(check({ y: -1.01 })).toBe('invalid');
        expect(check({ x: NaN })).toBe('invalid');
        expect(check({ x: Infinity })).toBe('invalid');
        expect(check({ x: '0' })).toBe('invalid');
        expect(check({ force: -0.1 })).toBe('invalid');
        expect(check({ force: NaN })).toBe('invalid');
        expect(check({ force: undefined })).toBe('invalid');
        expect(check({ direction: 'x'.repeat(17) })).toBe('invalid');
        expect(check({ direction: 3 })).toBe('invalid');
    });

    it('checks the joystick action form', () => {
        const check = (action: unknown) =>
            checkControllerAction(layout, 'joystick', { id: 'stick', action });

        expect(check(true)).toBe('valid');
        expect(check(false)).toBe('invalid');
        expect(check('true')).toBe('invalid');
    });

    it('checks text length against maxLength or the default 100', () => {
        const check = (id: string, answer: unknown) =>
            checkControllerAction(layout, 'text', { id, answer });

        expect(check('short', 'abcde')).toBe('valid');
        expect(check('short', 'abcdef')).toBe('invalid');
        expect(check('name', 'x'.repeat(100))).toBe('valid');
        expect(check('name', 'x'.repeat(101))).toBe('invalid');
        expect(check('name', '')).toBe('invalid');
        expect(check('name', 5)).toBe('invalid');
    });

    it('refuses a whitespace-only text answer', () => {
        expect(checkControllerAction(layout, 'text', { id: 'name', answer: '   ' })).toBe(
            'invalid',
        );
        expect(checkControllerAction(layout, 'text', { id: 'name', answer: ' a ' })).toBe('valid');
    });

    it('checks the choice answer against the options', () => {
        const check = (answer: unknown) =>
            checkControllerAction(layout, 'choice', { id: 'pick', answer });

        expect(check('a')).toBe('valid');
        expect(check('c')).toBe('valid');
        expect(check('d')).toBe('invalid');
        expect(check('A')).toBe('invalid');
        expect(check(1)).toBe('invalid');
        expect(check(undefined)).toBe('invalid');
    });

    it('checks touch position, deltas and active flag', () => {
        const check = (extra: Record<string, unknown>) =>
            checkControllerAction(layout, 'touch', {
                id: 'zone',
                x: 0.5,
                y: 0.5,
                deltaX: 0,
                deltaY: 0,
                active: false,
                ...extra,
            });

        expect(check({})).toBe('valid');
        expect(check({ active: true, deltaX: 100, deltaY: -100 })).toBe('valid');
        expect(check({ active: 'yes' })).toBe('invalid');
        expect(check({ active: undefined })).toBe('invalid');
        expect(check({ x: 1.1 })).toBe('invalid');
        expect(check({ y: -0.1 })).toBe('invalid');
        expect(check({ x: NaN })).toBe('invalid');
        expect(check({ deltaX: Infinity })).toBe('invalid');
        expect(check({ deltaY: '1' })).toBe('invalid');
    });

    it('checks motion parts, accepting null axes', () => {
        const empty = { x: null, y: null, z: null };
        const check = (extra: Record<string, unknown>) =>
            checkControllerAction(layout, 'motion', {
                id: 'tilt',
                acceleration: empty,
                rotation: empty,
                orientation: empty,
                ...extra,
            });

        expect(check({})).toBe('valid');
        expect(check({ acceleration: { x: 1, y: null, z: -2 } })).toBe('valid');
        expect(check({ acceleration: null })).toBe('invalid');
        expect(check({ rotation: 'x' })).toBe('invalid');
        expect(check({ orientation: [] })).toBe('invalid');
        expect(check({ acceleration: { x: NaN, y: 0, z: 0 } })).toBe('invalid');
        expect(check({ rotation: { x: 0, y: 0 } })).toBe('invalid');
        expect(check({ orientation: { x: 0, y: Infinity, z: 0 } })).toBe('invalid');
        expect(check({ acceleration: undefined })).toBe('invalid');
    });
});
