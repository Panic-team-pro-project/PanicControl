import { useCallback, useState } from 'react';
import type { TouchPoint, TouchTrail } from './freeTouch.types';
import { trailLength } from './touchZone';

export function useTouchTrail(): TouchTrail {
    const [active, setActive] = useState(false);
    const [position, setPosition] = useState<TouchPoint>({ x: 0.5, y: 0.5 });
    const [trail, setTrail] = useState<TouchPoint[]>([]);

    const start = useCallback((point: TouchPoint) => {
        setPosition(point);
        setTrail([point]);
        setActive(true);
    }, []);

    const move = useCallback((point: TouchPoint) => {
        setPosition(point);
        setTrail((previous) => [...previous.slice(-(trailLength - 1)), point]);
    }, []);

    const end = useCallback(() => {
        setActive(false);
        setTrail([]);
    }, []);

    return { active, position, trail, start, move, end, setPosition };
}
