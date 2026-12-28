/** Type guards shared by the payload parsers of every package. */

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNonEmptyString(value: unknown): value is string {
    return typeof value === 'string' && value.length > 0;
}

export function isStringOrNull(value: unknown): value is string | null {
    return value === null || typeof value === 'string';
}

export function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

export function isInRange(value: unknown, min: number, max: number): boolean {
    return isFiniteNumber(value) && value >= min && value <= max;
}
