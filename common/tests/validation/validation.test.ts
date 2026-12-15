import { describe, expect, it } from 'vitest';
import {
    isFiniteNumber,
    isInRange,
    isNonEmptyString,
    isPlainObject,
    isStringOrNull,
} from '../../validation/validation.js';

describe('isPlainObject', () => {
    it('accepts objects only', () => {
        expect(isPlainObject({ a: 1 })).toBe(true);
        expect(isPlainObject([])).toBe(false);
        expect(isPlainObject(null)).toBe(false);
        expect(isPlainObject('x')).toBe(false);
    });
});

describe('isNonEmptyString', () => {
    it('refuses the empty string and other types', () => {
        expect(isNonEmptyString('a')).toBe(true);
        expect(isNonEmptyString('')).toBe(false);
        expect(isNonEmptyString(1)).toBe(false);
    });
});

describe('isStringOrNull', () => {
    it('accepts a string or null', () => {
        expect(isStringOrNull('')).toBe(true);
        expect(isStringOrNull(null)).toBe(true);
        expect(isStringOrNull(undefined)).toBe(false);
    });
});

describe('isFiniteNumber / isInRange', () => {
    it('refuses NaN and infinities', () => {
        expect(isFiniteNumber(0)).toBe(true);
        expect(isFiniteNumber(Number.NaN)).toBe(false);
        expect(isFiniteNumber(Infinity)).toBe(false);
    });

    it('includes the bounds', () => {
        expect(isInRange(-1, -1, 1)).toBe(true);
        expect(isInRange(1, -1, 1)).toBe(true);
        expect(isInRange(1.01, -1, 1)).toBe(false);
        expect(isInRange('0', -1, 1)).toBe(false);
    });
});
