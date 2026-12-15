import { isPlainObject } from 'common/validation';
import { maxMessageBytes } from '../config.js';

export type Checked<T> = { ok: true; value: T } | { ok: false; reason: string };

export interface GameMessage {
    type: string;
    data: unknown;
}

const typePattern = /^[A-Za-z0-9_.:-]+$/;
const typeMaxLength = 64;
const labelMaxLength = 50;

export function checkMessageType(type: unknown): Checked<string> {
    if (typeof type !== 'string' || type.length < 1 || type.length > typeMaxLength) {
        return { ok: false, reason: `type must be a string of 1 to ${typeMaxLength} characters` };
    }
    if (!typePattern.test(type)) {
        return { ok: false, reason: 'type contains forbidden characters' };
    }

    return { ok: true, value: type };
}

export function checkMessageData(
    data: unknown,
    maxBytes: number = maxMessageBytes,
): Checked<unknown> {
    if (data === undefined) {
        return { ok: true, value: undefined };
    }

    let json: string | undefined;
    try {
        json = JSON.stringify(data);
    } catch {
        return { ok: false, reason: 'data is not serialisable' };
    }
    if (json === undefined) {
        return { ok: false, reason: 'data is not serialisable' };
    }
    if (Buffer.byteLength(json) > maxBytes) {
        return { ok: false, reason: `data is larger than ${maxBytes} bytes` };
    }

    return { ok: true, value: data };
}

export function checkLabel(label: unknown): Checked<string | null> {
    if (label === null) {
        return { ok: true, value: null };
    }
    if (typeof label !== 'string') {
        return { ok: false, reason: 'label must be a string or null' };
    }
    const trimmed = label.trim();
    if (trimmed.length < 1 || trimmed.length > labelMaxLength) {
        return { ok: false, reason: `label must be 1 to ${labelMaxLength} characters` };
    }

    return { ok: true, value: trimmed };
}

export function readGameMessage(payload: unknown): GameMessage | undefined {
    if (!isPlainObject(payload)) {
        return undefined;
    }
    const type = checkMessageType(payload.type);
    const data = checkMessageData(payload.data);
    if (!type.ok || !data.ok) {
        return undefined;
    }

    return { type: type.value, data: data.value };
}
