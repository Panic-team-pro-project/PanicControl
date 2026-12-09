import type { JSX } from 'react';
import type { TouchSdk } from './freeTouch.types';
import { useFreeTouch } from './useFreeTouch';
import './FreeTouchControls.css';

interface FreeTouchControlsProps {
    id: string;
    question?: string;
    sdk: TouchSdk;
    disabled?: boolean;
}

export function FreeTouchControls({
    id,
    sdk,
    disabled = false,
}: FreeTouchControlsProps): JSX.Element {
    const { active, position, trail, handlers } = useFreeTouch(sdk, id, disabled);

    return (
        <section className="free-touch-controls">
            <div
                className={`free-touch-zone ${active ? 'touch-active' : ''} ${
                    disabled ? 'touch-disabled' : ''
                }`}
                {...handlers}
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
