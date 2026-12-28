import { describe, expect, it } from 'vitest';
import {
    isControllerComponentType,
    layoutComponentTypes,
} from '../../controllerLayout/controllerLayout.js';

describe('isControllerComponentType', () => {
    it('knows the layout types only', () => {
        for (const type of layoutComponentTypes) expect(isControllerComponentType(type)).toBe(true);
        expect(isControllerComponentType('drawing')).toBe(false);
        expect(isControllerComponentType('jump')).toBe(false);
    });
});
