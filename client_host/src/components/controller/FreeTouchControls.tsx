import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ControllerSDK } from 'sdk';
import '../../css/FreeTouchControls.css';

interface TouchData {
    x: number;
    y: number;
    deltaX: number;
    deltaY: number;
    active: boolean;
}

interface FreeTouchControlsProps {
    question?: string;
    sdk: ControllerSDK<{ touch: TouchData }>;
    disabled?: boolean;
}

interface TouchPoint {
    x: number;
    y: number;
}

export function FreeTouchControls({ sdk, disabled = false }: FreeTouchControlsProps) {
    const [active, setActive] = useState(false);
    const [position, setPosition] = useState<TouchPoint>({
        x: 0.5,
        y: 0.5,
    });
    const [trail, setTrail] = useState<TouchPoint[]>([]);

    const activePointer = useRef<number | null>(null);
    const lastPosition = useRef<TouchPoint>({ x: 0, y: 0 });

    const getPosition = (event: ReactPointerEvent<HTMLDivElement>): TouchPoint => {
        const rect = event.currentTarget.getBoundingClientRect();

        return {
            x: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
            y: Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
        };
    };

    const finishTouch = useCallback(() => {
        if (activePointer.current === null) return;

        sdk.sendAction('touch', {
            ...lastPosition.current,
            deltaX: 0,
            deltaY: 0,
            active: false,
        });

        activePointer.current = null;
        setActive(false);
        setTrail([]);
    }, [sdk]);

    const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (disabled || activePointer.current !== null) return;
        if (event.pointerType === 'mouse' && event.button !== 0) return;

        event.preventDefault();

        activePointer.current = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);

        const point = getPosition(event);

        lastPosition.current = point;
        setPosition(point);
        setTrail([point]);
        setActive(true);

        sdk.sendAction('touch', {
            ...point,
            deltaX: 0,
            deltaY: 0,
            active: true,
        });
    };

    const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (disabled || activePointer.current !== event.pointerId) return;

        event.preventDefault();

        const point = getPosition(event);

        const deltaX = point.x - lastPosition.current.x;
        const deltaY = point.y - lastPosition.current.y;

        lastPosition.current = point;

        setPosition(point);

        setTrail((previous) => [...previous.slice(-15), point]);

        sdk.sendAction('touch', {
            ...point,
            deltaX,
            deltaY,
            active: true,
        });
    };

    const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (activePointer.current !== event.pointerId) return;

        event.preventDefault();

        lastPosition.current = getPosition(event);
        setPosition(lastPosition.current);

        finishTouch();
    };

    const handlePointerCancel = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (activePointer.current !== event.pointerId) return;
        finishTouch();
    };

    useEffect(() => {
        const handleVisibility = () => {
            if (document.visibilityState === 'hidden') {
                finishTouch();
            }
        };

        window.addEventListener('blur', finishTouch);
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            window.removeEventListener('blur', finishTouch);
            document.removeEventListener('visibilitychange', handleVisibility);
            finishTouch();
        };
    }, [finishTouch]);

    useEffect(() => {
        if (disabled) finishTouch();
    }, [disabled, finishTouch]);

    return (
        <section className="free-touch-controls">
            {/* <header className="free-touch-question">
                <span>TOUCH CONTROLLER</span>
                <h2>{question}</h2>
                <p>Glisse ton doigt librement sur la zone</p>
            </header> */}

            <div
                className={`free-touch-zone ${active ? 'touch-active' : ''} ${
                    disabled ? 'touch-disabled' : ''
                }`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
                onLostPointerCapture={(event) => {
                    if (activePointer.current === event.pointerId) {
                        finishTouch();
                    }
                }}
                onContextMenu={(event) => event.preventDefault()}
                style={{ touchAction: 'none' }}
                aria-label="Touch control area"
            >
                <div className="touch-grid" />

                {active && (
                    <div className="touch-trail">
                        {trail.map((point, index) => (
                            <span
                                key={index}
                                className="touch-trail-point"
                                style={{
                                    left: `${point.x * 100}%`,
                                    top: `${point.y * 100}%`,
                                    opacity: (index + 1) / trail.length,
                                }}
                            />
                        ))}
                    </div>
                )}

                <div
                    className={`touch-cursor ${active ? 'visible' : ''}`}
                    style={{
                        left: `${position.x * 100}%`,
                        top: `${position.y * 100}%`,
                    }}
                >
                    <div className="touch-cursor-ring" />
                    <div className="touch-cursor-core" />
                </div>

                {!active && !disabled && (
                    <div className="touch-zone-prompt">
                        <span>+</span>
                        <p>TOUCH HERE</p>
                    </div>
                )}

                {disabled && (
                    <div className="touch-zone-prompt">
                        <p>CONTROLLER DISABLED</p>
                    </div>
                )}

                <div className="touch-coordinates">
                    X: {position.x.toFixed(2)} / Y: {position.y.toFixed(2)}
                </div>
            </div>

            <footer className="free-touch-footer">
                <span className={`free-touch-dot ${active ? 'active' : ''}`} />
                {disabled
                    ? 'CONTROLLER DISABLED'
                    : active
                      ? 'FINGER DETECTED'
                      : 'WAITING FOR INPUT'}
            </footer>
        </section>
    );
}
