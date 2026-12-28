import { ApiErrorCodes, isAvatarId } from 'common/accounts';
import type { AvatarId, DeleteAccountBody } from 'common/accounts';
import { isPlainObject } from 'common/validation';
import type { ProfilePayloadResult } from './accounts.types.js';
import { isCheckablePassword } from './credentials.js';

function hasExactKey(body: unknown, key: string): body is Record<string, unknown> {
    if (!isPlainObject(body)) {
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
    if (!isCheckablePassword(password)) {
        return { ok: false, code: ApiErrorCodes.invalidPayload };
    }

    return { ok: true, value: { password } };
}
