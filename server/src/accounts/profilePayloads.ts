import { ApiErrorCodes, isAvatarId } from 'common/accounts';
import type { AvatarId, DeleteAccountBody } from 'common/accounts';
import type { ProfilePayloadResult } from './accounts.types.js';

const maxPasswordBytes = 72;

function hasExactKey(body: unknown, key: string): body is Record<string, unknown> {
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
        return false;
    }
    const keys = Object.keys(body);

    return keys.length === 1 && keys[0] === key;
}

export function parseProfileUpdate(body: unknown): ProfilePayloadResult<AvatarId | null> {
    if (!hasExactKey(body, 'avatar')) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    const { avatar } = body;
    if (avatar === null) {
        return { ok: true, value: null };
    }
    if (typeof avatar !== 'string') {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }
    if (!isAvatarId(avatar)) {
        return { ok: false, code: ApiErrorCodes.invalidAvatar };
    }

    return { ok: true, value: avatar };
}

export function parseAccountDeletion(body: unknown): ProfilePayloadResult<DeleteAccountBody> {
    if (!hasExactKey(body, 'password')) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    const { password } = body;
    if (
        typeof password !== 'string' ||
        password === '' ||
        Buffer.byteLength(password, 'utf8') > maxPasswordBytes
    ) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    return { ok: true, value: { password } };
}
