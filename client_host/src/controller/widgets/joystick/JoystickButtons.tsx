import type { JSX } from 'react';
import { useEffect, useRef } from 'react';
import nipplejs from 'nipplejs';
import { useLatest } from '../../../shared/hooks/useLatest';
import './JoystickButtons.css';

interface JoystickData {
    x: number;
    y: number;
    force: number;
    direction?: string;
}

interface GameControlsProps {
    onMove?: (data: JoystickData) => void;
    onRelease?: () => void;
    onAction: () => void;
    disabled?: boolean;
}

interface JoystickEventData {
    vector: { x: number; y: number };
    force: number;
    direction?: { angle?: string };
}

interface JoystickMoveEvent {
    type: 'move';
    target: unknown;
    data: JoystickEventData;
}

interface JoystickManagerEvents {
    on(event: 'move', callback: (event: JoystickMoveEvent) => void): this;

    on(event: 'end', callback: () => void): this;

    destroy(): void;
}

/** `joystick` component: an analog stick and an action button. */
export function GameControls({
    onMove,
    onRelease,
    disabled = false,
}: GameControlsProps): JSX.Element {
    const joystickZone = useRef<HTMLDivElement>(null);
    // Latest callbacks, so the joystick is not rebuilt when they change.
    const callbacks = useLatest({ onMove, onRelease });

    useEffect(() => {
        const zone = joystickZone.current;
        if (!zone || disabled) return;

        const manager = nipplejs.create({
            zone,
            mode: 'static',
            position: { left: '50%', top: '50%' },
            color: '#ffffff',
            size: 150,
            threshold: 0.1,
            fadeTime: 150,
            multitouch: false,
            maxNumberOfJoysticks: 1,
            restJoystick: true,
        }) as unknown as JoystickManagerEvents;

        manager.on('move', (event) => {
            const data = event.data;

            if (!data?.vector) return;

            callbacks.current.onMove?.({
                x: data.vector.x,
                y: data.vector.y,
                force: data.force,
                direction: data.direction?.angle,
            });
        });

        manager.on('end', () => {
            callbacks.current.onRelease?.();
        });

        return () => manager.destroy();
    }, [disabled, callbacks]);

    return (
        <section className="game-controls">
            {/* <header className="game-controls-instructions">
                <h2>À toi de jouer !</h2>
                <p>Utilise les commandes pour jouer.</p>
            </header> */}

            <div className="game-controls-layout">
                <div className="joystick-container">
                    <div ref={joystickZone} className="joystick-zone" />
                    {/* <p>JOYSTICK</p>
                    <span>Déplace-toi dans toutes les directions</span> */}
                </div>

                {/* <div className="action-container">
                    <button
                        type="button"
                        className="game-action-button"
                        onClick={onAction}
                        disabled={disabled}
                    >
                        ACTION
                    </button>
                    <p>BOUTON ACTION</p>
                    <span>Appuie pour effectuer une action</span>
                </div> */}
            </div>
        </section>
    );
}
