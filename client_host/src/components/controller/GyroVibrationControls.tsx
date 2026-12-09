import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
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
    motion: SensorData & { id: string };
};

type ControllerMessages = {
    vibrate: {
        pattern?: number[];
    };
};

interface GyroVibrationControlsProps {
    id: string;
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

const finiteOrNull = (value: number | null) =>
    value !== null && Number.isFinite(value) ? value : null;

const cleanValues = (values: SensorValues): SensorValues => ({
    x: finiteOrNull(values.x),
    y: finiteOrNull(values.y),
    z: finiteOrNull(values.z),
});

function formatValue(value: number | null) {
    return value === null ? '--' : value.toFixed(2);
}

export function GyroVibrationControls({ id, sdk, disabled = false }: GyroVibrationControlsProps) {
    const [sensorData, setSensorData] = useState<SensorData>(EMPTY_DATA);
    const [sensorStatus, setSensorStatus] = useState<
        'waiting' | 'active' | 'permission' | 'unsupported'
    >(() => {
        const motion = typeof DeviceMotionEvent === 'undefined' ? null : DeviceMotionEvent;
        const orientation =
            typeof DeviceOrientationEvent === 'undefined' ? null : DeviceOrientationEvent;

        return typeof (motion as MotionPermissionConstructor | null)?.requestPermission ===
            'function' ||
            typeof (orientation as OrientationPermissionConstructor | null)?.requestPermission ===
                'function'
            ? 'permission'
            : 'waiting';
    });
    const [touchMode, setTouchMode] = useState(false);
    const padVisible = touchMode || sensorStatus === 'unsupported' || sensorStatus === 'permission';
    const padVisibleRef = useRef(padVisible);
    const padLastSent = useRef(0);
    const padPending = useRef<{ beta: number; gamma: number } | null>(null);
    const padTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const padDragging = useRef(false);

    const [vibrationSupported, setVibrationSupported] = useState(false);

    const lastSent = useRef(0);

    useEffect(() => {
        padVisibleRef.current = padVisible;
    }, [padVisible]);

    useEffect(
        () => () => {
            if (padTimer.current !== null) {
                clearTimeout(padTimer.current);
            }
        },
        [],
    );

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

        let pending: SensorData | null = null;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const sendPending = () => {
            timer = null;
            if (!pending) {
                return;
            }

            lastSent.current = Date.now();
            sdk.sendAction('motion', {
                id,
                acceleration: cleanValues(pending.acceleration),
                rotation: cleanValues(pending.rotation),
                orientation: cleanValues(pending.orientation),
            });
            pending = null;
        };

        const handleMotion = (event: DeviceMotionEvent) => {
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

            if (disabled || padVisibleRef.current) {
                return;
            }

            pending = data;
            const wait = 50 - (Date.now() - lastSent.current);

            if (wait <= 0) {
                sendPending();
            } else {
                timer ??= setTimeout(sendPending, wait);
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

            if (timer !== null) {
                clearTimeout(timer);
            }
        };
    }, [sdk, disabled, id]);

    const sendTilt = useCallback(
        (beta: number, gamma: number) => {
            sdk.sendAction('motion', {
                id,
                acceleration: { ...EMPTY_VALUES },
                rotation: { ...EMPTY_VALUES },
                orientation: { x: 0, y: beta, z: gamma },
            });
        },
        [sdk, id],
    );

    useEffect(() => {
        if ((padVisible && !disabled) || !padDragging.current) {
            return;
        }

        if (padTimer.current !== null) {
            clearTimeout(padTimer.current);
        }

        padTimer.current = null;
        padPending.current = null;
        padDragging.current = false;
        sendTilt(0, 0);
    }, [padVisible, disabled, sendTilt]);

    const handlePadMove = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (disabled || !event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        padDragging.current = true;
        const rect = event.currentTarget.getBoundingClientRect();
        const toAngle = (offset: number, size: number) =>
            Math.max(-90, Math.min(90, ((offset - size / 2) / (size / 2)) * 90));

        padPending.current = {
            beta: toAngle(event.clientY - rect.top, rect.height),
            gamma: toAngle(event.clientX - rect.left, rect.width),
        };

        const wait = 50 - (Date.now() - padLastSent.current);
        const flush = () => {
            padTimer.current = null;
            if (disabled || !padVisibleRef.current || !padPending.current) {
                return;
            }

            padLastSent.current = Date.now();
            sendTilt(padPending.current.beta, padPending.current.gamma);
            padPending.current = null;
        };

        if (wait <= 0) {
            flush();
        } else {
            padTimer.current ??= setTimeout(flush, wait);
        }
    };

    const handlePadEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
            return;
        }

        if (padTimer.current !== null) {
            clearTimeout(padTimer.current);
        }

        padTimer.current = null;
        padPending.current = null;
        padDragging.current = false;
        padLastSent.current = Date.now();

        if (!disabled) {
            sendTilt(0, 0);
        }
    };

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

            <button
                type="button"
                className="sensor-touch-toggle"
                aria-pressed={padVisible}
                onClick={() => setTouchMode((previous) => !previous)}
                disabled={
                    disabled || sensorStatus === 'unsupported' || sensorStatus === 'permission'
                }
            >
                USE TOUCH
            </button>

            {padVisible && (
                <div
                    className="sensor-touch-pad"
                    role="application"
                    aria-label="Touch tilt pad: drag to tilt, release to center"
                    onPointerDown={(event) => {
                        event.currentTarget.setPointerCapture(event.pointerId);
                        handlePadMove(event);
                    }}
                    onPointerMove={handlePadMove}
                    onPointerUp={handlePadEnd}
                    onPointerCancel={handlePadEnd}
                    onContextMenu={(event) => event.preventDefault()}
                >
                    DRAG TO TILT
                </div>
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
