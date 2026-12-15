import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { createRateLimiter } from '../../logic/rateLimiter';
import type { DeviceSensors, MotionSdk, SensorData, SensorStatus } from './gyro.types';
import {
    cleanValues,
    emptyData,
    emptyValues,
    hasSensors,
    initialSensorStatus,
    motionIntervalMs,
    readMotion,
    readOrientation,
    requestSensorPermission,
} from './sensors';

export function useDeviceSensors(
    sdk: MotionSdk,
    id: string,
    disabled: boolean,
    padVisibleRef: RefObject<boolean>,
): DeviceSensors {
    const [sensorData, setSensorData] = useState<SensorData>(emptyData);
    const [sensorStatus, setSensorStatus] = useState<SensorStatus>(() =>
        hasSensors() ? initialSensorStatus() : 'unsupported',
    );

    useEffect(() => {
        if (!hasSensors()) {
            return;
        }

        let orientation = emptyValues;
        const limiter = createRateLimiter((data: SensorData) => {
            sdk.sendAction('motion', {
                id,
                acceleration: cleanValues(data.acceleration),
                rotation: cleanValues(data.rotation),
                orientation: cleanValues(data.orientation),
            });
        }, motionIntervalMs);

        const handleOrientation = (event: DeviceOrientationEvent): void => {
            orientation = readOrientation(event);
            setSensorData((previous) => ({ ...previous, orientation }));
            setSensorStatus('active');
        };
        const handleMotion = (event: DeviceMotionEvent): void => {
            const motion = readMotion(event);
            setSensorData((previous) => ({ ...previous, ...motion }));
            setSensorStatus('active');
            if (!disabled && !padVisibleRef.current) {
                limiter.push({ ...motion, orientation });
            }
        };

        window.addEventListener('deviceorientation', handleOrientation);
        window.addEventListener('devicemotion', handleMotion);
        return () => {
            window.removeEventListener('deviceorientation', handleOrientation);
            window.removeEventListener('devicemotion', handleMotion);
            limiter.cancel();
        };
    }, [sdk, disabled, id, padVisibleRef]);

    async function requestPermission(): Promise<void> {
        setSensorStatus(await requestSensorPermission());
    }

    return { sensorData, sensorStatus, requestPermission };
}
