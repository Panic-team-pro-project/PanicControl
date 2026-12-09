import { useCallback, useEffect, useRef, useState } from 'react';
import type { ControllerSDK } from 'sdk';
import '../../css/GyroVibrationControls.css';

interface SensorValues {
    x: number | null;
    y: number | null;
    z: number | null;
}

interface SensorData {
    acceleration: SensorValues;
    rotation: SensorValues;
    orientation: SensorValues;
}

type SensorActions = {
    sensorUpdate: SensorData;
};

type ControllerMessages = {
    vibrate: {
        pattern?: number[];
    };
};

interface GyroVibrationControlsProps {
    sdk: ControllerSDK<SensorActions, ControllerMessages>;
    disabled?: boolean;
}

type MotionPermissionConstructor = typeof DeviceMotionEvent & {
    requestPermission?: () => Promise<PermissionState>;
};

type OrientationPermissionConstructor = typeof DeviceOrientationEvent & {
    requestPermission?: () => Promise<PermissionState>;
};

const EMPTY_VALUES: SensorValues = {
    x: null,
    y: null,
    z: null,
};

const EMPTY_DATA: SensorData = {
    acceleration: { ...EMPTY_VALUES },
    rotation: { ...EMPTY_VALUES },
    orientation: { ...EMPTY_VALUES },
};

function formatValue(value: number | null) {
    return value === null ? '--' : value.toFixed(2);
}

export function GyroVibrationControls({ sdk, disabled = false }: GyroVibrationControlsProps) {
    const [sensorData, setSensorData] = useState<SensorData>(EMPTY_DATA);
    const [sensorStatus, setSensorStatus] = useState<
        'waiting' | 'active' | 'permission' | 'unsupported'
    >('waiting');

    const [vibrationSupported, setVibrationSupported] = useState(false);

    const lastSent = useRef(0);

    // Check device capabilities and automatically start listening.
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setVibrationSupported(
            typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function',
        );

        if (
            typeof DeviceMotionEvent === 'undefined' &&
            typeof DeviceOrientationEvent === 'undefined'
        ) {
            setSensorStatus('unsupported');
            return;
        }

        const handleOrientation = (event: DeviceOrientationEvent) => {
            const values = {
                x: event.alpha,
                y: event.beta,
                z: event.gamma,
            };

            setSensorData((previous) => ({
                ...previous,
                orientation: values,
            }));

            setSensorStatus('active');
        };

        const handleMotion = (event: DeviceMotionEvent) => {
            const now = Date.now();

            // Limit network updates to 20 per second.
            if (now - lastSent.current < 50) return;

            lastSent.current = now;

            const data: SensorData = {
                acceleration: {
                    x: event.accelerationIncludingGravity?.x ?? null,
                    y: event.accelerationIncludingGravity?.y ?? null,
                    z: event.accelerationIncludingGravity?.z ?? null,
                },
                rotation: {
                    x: event.rotationRate?.alpha ?? null,
                    y: event.rotationRate?.beta ?? null,
                    z: event.rotationRate?.gamma ?? null,
                },
                orientation: sensorDataRef.current,
            };

            setSensorData((previous) => ({
                ...previous,
                acceleration: data.acceleration,
                rotation: data.rotation,
            }));

            setSensorStatus('active');

            if (!disabled) {
                sdk.sendAction('sensorUpdate', data);
            }
        };

        const sensorDataRef = { current: EMPTY_VALUES };

        const handleOrientationWithRef = (event: DeviceOrientationEvent) => {
            sensorDataRef.current = {
                x: event.alpha,
                y: event.beta,
                z: event.gamma,
            };

            handleOrientation(event);
        };

        window.addEventListener('deviceorientation', handleOrientationWithRef);

        window.addEventListener('devicemotion', handleMotion);

        return () => {
            window.removeEventListener('deviceorientation', handleOrientationWithRef);

            window.removeEventListener('devicemotion', handleMotion);
        };
    }, [sdk, disabled]);

    // iOS permission request. Must be called from a button click.
    const requestSensorPermission = useCallback(async () => {
        try {
            const motion = DeviceMotionEvent as MotionPermissionConstructor;
            const orientation = DeviceOrientationEvent as OrientationPermissionConstructor;

            const requests: Promise<PermissionState>[] = [];

            if (typeof motion.requestPermission === 'function') {
                requests.push(motion.requestPermission());
            }

            if (typeof orientation.requestPermission === 'function') {
                requests.push(orientation.requestPermission());
            }

            if (requests.length === 0) {
                setSensorStatus('active');
                return;
            }

            const permissions = await Promise.all(requests);

            if (permissions.every((permission) => permission === 'granted')) {
                setSensorStatus('waiting');
            } else {
                setSensorStatus('permission');
            }
        } catch {
            setSensorStatus('permission');
        }
    }, []);

    // Receive vibration requests from the console.
    useEffect(() => {
        return sdk.onMessage('vibrate', ({ pattern }) => {
            if (typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern ?? [150]);
            }
        });
    }, [sdk]);

    // Test vibration locally.
    const testVibration = useCallback(() => {
        if (!disabled && vibrationSupported) {
            navigator.vibrate([100, 50, 100]);
        }
    }, [disabled, vibrationSupported]);

    const renderValues = (values: SensorValues) => (
        <div className="sensor-values">
            <div>
                <span>X</span>
                <strong>{formatValue(values.x)}</strong>
            </div>
            <div>
                <span>Y</span>
                <strong>{formatValue(values.y)}</strong>
            </div>
            <div>
                <span>Z</span>
                <strong>{formatValue(values.z)}</strong>
            </div>
        </div>
    );

    return (
        <section className="mobile-sensors-controller">
            <div className="sensor-live-status">
                <span className={`sensor-status-dot ${sensorStatus}`} />
                {sensorStatus === 'active' && 'SENSORS ACTIVE'}
                {sensorStatus === 'waiting' && 'WAITING FOR SENSOR DATA'}
                {sensorStatus === 'permission' && 'PERMISSION REQUIRED'}
                {sensorStatus === 'unsupported' && 'SENSORS UNSUPPORTED'}
            </div>

            {sensorStatus === 'permission' && (
                <button
                    className="sensor-enable-button"
                    onClick={requestSensorPermission}
                    disabled={disabled}
                >
                    AUTHORIZE DEVICE SENSORS
                </button>
            )}

            <div className="sensor-grid">
                <article className="sensor-card">
                    <div className="sensor-card-heading">
                        <span className="sensor-icon">↻</span>
                        <div>
                            <h3>ACCELEROMETER</h3>
                            <p>Acceleration including gravity (m/s²)</p>
                        </div>
                    </div>

                    {renderValues(sensorData.acceleration)}
                </article>

                <article className="sensor-card">
                    <div className="sensor-card-heading">
                        <span className="sensor-icon">⌁</span>
                        <div>
                            <h3>GYROSCOPE</h3>
                            <p>Rotation rate (°/s)</p>
                        </div>
                    </div>

                    {renderValues(sensorData.rotation)}
                </article>

                <article className="sensor-card">
                    <div className="sensor-card-heading">
                        <span className="sensor-icon">◎</span>
                        <div>
                            <h3>ORIENTATION</h3>
                            <p>Device orientation (degrees)</p>
                        </div>
                    </div>

                    {renderValues(sensorData.orientation)}
                </article>
            </div>

            <div className="sensor-vibration-card">
                <div>
                    <h3>HAPTIC FEEDBACK</h3>
                    <p>
                        {vibrationSupported
                            ? 'Your device supports vibration.'
                            : 'Vibration is not supported by this browser.'}
                    </p>
                </div>

                <button
                    className="sensor-vibration-button"
                    onClick={testVibration}
                    disabled={!vibrationSupported || disabled}
                >
                    TEST VIBRATION
                </button>
            </div>

            <footer className="sensor-footer">PANIC CONTROL · LIVE MOBILE SENSORS</footer>
        </section>
    );
}
