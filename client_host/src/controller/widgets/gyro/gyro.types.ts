import type { PointerEvent } from 'react';
import type { ControllerSDK, SensorValues } from 'sdk';

export interface SensorData {
    acceleration: SensorValues;
    rotation: SensorValues;
    orientation: SensorValues;
}

export type SensorStatus = 'waiting' | 'active' | 'permission' | 'unsupported';

type SensorActions = { motion: SensorData & { id: string } };

type ControllerMessages = { vibrate: { pattern?: number[] } };

export type MotionSdk = ControllerSDK<SensorActions, ControllerMessages>;

export type PermissionConstructor = { requestPermission?: () => Promise<PermissionState> };

export interface DeviceSensors {
    sensorData: SensorData;
    sensorStatus: SensorStatus;
    requestPermission: () => Promise<void>;
}

export interface TiltPadHandlers {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
    onPointerCancel: (event: PointerEvent<HTMLDivElement>) => void;
}
