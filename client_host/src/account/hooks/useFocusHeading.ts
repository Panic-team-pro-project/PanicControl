import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';

// Moves focus to the page heading on mount (or once `ready`, for pages that wait for data).
export function useFocusHeading(ready = true): RefObject<HTMLHeadingElement | null> {
    const ref = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        if (ready) {
            ref.current?.focus();
        }
    }, [ready]);

    return ref;
}
