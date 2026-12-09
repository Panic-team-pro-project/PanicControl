import type { SensorValues } from 'sdk';
import type { PermissionConstructor, SensorData, SensorStatus } from './gyro.types';

export const motionIntervalMs = 50;

export const emptyValues: SensorValues = { x: null, y: null, z: null };

export const emptyData: SensorData = {
    acceleration: { ...emptyValues },
    rotation: { ...emptyValues },
    orientation: { ...emptyValues },
};

const finiteOrNull = (value: number | null): number | null =>
    value !== null && Number.isFinite(value) ? value : null;

export function cleanValues(values: SensorValues): SensorValues {
    return { x: finiteOrNull(values.x), y: finiteOrNull(values.y), z: finiteOrNull(values.z) };
}

export function formatValue(value: number | null): string {
    return value === null ? '--' : value.toFixed(2);
}

export function hasSensors(): boolean {
    return (
        typeof DeviceMotionEvent !== 'undefined' || typeof DeviceOrientationEvent !== 'undefined'
    );
}

function permissionConstructors(): PermissionConstructor[] {
    const constructors: PermissionConstructor[] = [];
    if (typeof DeviceMotionEvent !== 'undefined') {
        constructors.push(DeviceMotionEvent as PermissionConstructor);
    }
    if (typeof DeviceOrientationEvent !== 'undefined') {
        constructors.push(DeviceOrientationEvent as PermissionConstructor);
    }

    return constructors;
}

export function initialSensorStatus(): SensorStatus {
    const needsPermission = permissionConstructors().some(
        (c) => typeof c.requestPermission === 'function',
    );
    return needsPermission ? 'permission' : 'waiting';
}

export async function requestSensorPermission(): Promise<SensorStatus> {
    try {
        const requests = permissionConstructors()
            .map((c) => c.requestPermission?.())
            .filter((r): r is Promise<PermissionState> => r !== undefined);
        if (requests.length === 0) {
            return 'active';
        }

        const permissions = await Promise.all(requests);
        return permissions.every((p) => p === 'granted') ? 'waiting' : 'permission';
    } catch {
        return 'permission';
    }
}

export function readMotion(event: DeviceMotionEvent): Omit<SensorData, 'orientation'> {
    const gravity = event.accelerationIncludingGravity;
    const rate = event.rotationRate;
    return {
        acceleration: { x: gravity?.x ?? null, y: gravity?.y ?? null, z: gravity?.z ?? null },
        rotation: { x: rate?.alpha ?? null, y: rate?.beta ?? null, z: rate?.gamma ?? null },
    };
}

export function readOrientation(event: DeviceOrientationEvent): SensorValues {
    return { x: event.alpha, y: event.beta, z: event.gamma };
}

export function padAngle(offset: number, size: number): number {
    return Math.max(-90, Math.min(90, ((offset - size / 2) / (size / 2)) * 90));
}
