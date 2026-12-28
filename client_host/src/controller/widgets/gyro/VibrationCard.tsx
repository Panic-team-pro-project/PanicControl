import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import type { MotionSdk } from './gyro.types';

export default function VibrationCard({
    sdk,
    disabled,
}: {
    sdk: MotionSdk;
    disabled: boolean;
}): JSX.Element {
    const [supported] = useState(
        () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
    );

    useEffect(() => {
        return sdk.onMessage('vibrate', ({ pattern }) => {
            if (typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern ?? [150]);
            }
        });
    }, [sdk]);

    function test(): void {
        if (!disabled && supported) {
            navigator.vibrate([100, 50, 100]);
        }
    }

    return (
        <div className="sensor-vibration-card">
            <div>
                <h3>HAPTIC FEEDBACK</h3>
                <p>
                    {supported
                        ? 'Your device supports vibration.'
                        : 'Vibration is not supported by this browser.'}
                </p>
            </div>
            <button
                className="sensor-vibration-button"
                onClick={test}
                disabled={!supported || disabled}
            >
                TEST VIBRATION
            </button>
        </div>
    );
}
