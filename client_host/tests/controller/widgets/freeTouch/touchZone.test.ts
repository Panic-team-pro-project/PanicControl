import { describe, expect, it } from 'vitest';
import {
    mergeMoves,
    stillTouch,
    zonePosition,
} from '../../../../src/controller/widgets/freeTouch/touchZone';

const rect = { left: 100, top: 50, width: 200, height: 100 } as DOMRect;

describe('zonePosition', () => {
    it('gives the position from 0 to 1 inside the zone', () => {
        expect(zonePosition(200, 100, rect)).toEqual({ x: 0.5, y: 0.5 });
    });

    it('clamps a pointer outside the zone', () => {
        expect(zonePosition(0, 500, rect)).toEqual({ x: 0, y: 1 });
    });
});

describe('mergeMoves', () => {
    it('keeps the newer position and adds up the deltas', () => {
        const queued = { x: 0.1, y: 0.1, deltaX: 0.1, deltaY: -0.2, active: true };
        const next = { x: 0.3, y: 0.2, deltaX: 0.2, deltaY: 0.1, active: true };

        const merged = mergeMoves(queued, next);

        expect(merged).toMatchObject({ x: 0.3, y: 0.2, active: true });
        expect(merged.deltaX).toBeCloseTo(0.3);
        expect(merged.deltaY).toBeCloseTo(-0.1);
    });
});

describe('stillTouch', () => {
    it('has no movement', () => {
        expect(stillTouch({ x: 0.2, y: 0.4 }, false)).toEqual({
            x: 0.2,
            y: 0.4,
            deltaX: 0,
            deltaY: 0,
            active: false,
        });
    });
});
