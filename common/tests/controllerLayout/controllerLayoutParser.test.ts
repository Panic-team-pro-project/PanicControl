import { describe, expect, it } from 'vitest';
import { parseControllerLayout } from '../../controllerLayout/controllerLayoutParser.js';
import type { ControllerLayout } from '../../controllerLayout/controllerLayout.types.js';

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
