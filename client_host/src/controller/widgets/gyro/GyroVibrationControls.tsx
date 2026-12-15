import type { JSX } from 'react';
import { useEffect, useRef, useState } from 'react';
import type { MotionSdk, SensorStatus } from './gyro.types';
import SensorCards from './SensorCards';
import { useDeviceSensors } from './useDeviceSensors';
import { useTiltPad } from './useTiltPad';
import VibrationCard from './VibrationCard';
import './GyroVibrationControls.css';

interface GyroVibrationControlsProps {
    id: string;
    sdk: MotionSdk;
    disabled?: boolean;
}

const statusLabels: Record<SensorStatus, string> = {
    active: 'SENSORS ACTIVE',
    waiting: 'WAITING FOR SENSOR DATA',
    permission: 'PERMISSION REQUIRED',
    unsupported: 'SENSORS UNSUPPORTED',
};

export function GyroVibrationControls({
    id,
    sdk,
    disabled = false,
}: GyroVibrationControlsProps): JSX.Element {
    const [touchMode, setTouchMode] = useState(false);
    const padVisibleRef = useRef(false);
    const { sensorData, sensorStatus, requestPermission } = useDeviceSensors(
        sdk,
        id,
        disabled,
        padVisibleRef,
    );
    const noSensors = sensorStatus === 'unsupported' || sensorStatus === 'permission';
    const padVisible = touchMode || noSensors;
    useEffect(() => {
        padVisibleRef.current = padVisible;
    }, [padVisible]);

    const padHandlers = useTiltPad(sdk, id, disabled, padVisible, padVisibleRef);

    return (
        <section className="mobile-sensors-controller">
            <div className="sensor-live-status">
                <span className={`sensor-status-dot ${sensorStatus}`} />
                {statusLabels[sensorStatus]}
            </div>

            {sensorStatus === 'permission' && (
                <button
                    className="sensor-enable-button"
                    onClick={requestPermission}
                    disabled={disabled}
                >
                    AUTHORIZE DEVICE SENSORS
                </button>
            )}

            <button
                type="button"
                className="sensor-touch-toggle"
                aria-pressed={padVisible}
                onClick={() => setTouchMode((previous) => !previous)}
                disabled={disabled || noSensors}
            >
                USE TOUCH
            </button>

            {padVisible && (
                <div
                    className="sensor-touch-pad"
                    role="application"
                    aria-label="Touch tilt pad: drag to tilt, release to center"
                    {...padHandlers}
                    onContextMenu={(event) => event.preventDefault()}
                >
                    DRAG TO TILT
                </div>
            )}

            <SensorCards data={sensorData} />
            <VibrationCard sdk={sdk} disabled={disabled} />

            <footer className="sensor-footer">PANIC CONTROL · LIVE MOBILE SENSORS</footer>
        </section>
    );
}
