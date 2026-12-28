import bcrypt from 'bcryptjs';
import { ApiErrorCodes } from 'common/accounts';
import type { AvatarId, MeResponse } from 'common/accounts';
import type { Db, UpdateFilter } from 'mongodb';
import { usersCollectionName } from '../database/database.js';
import { toMeResponse } from './accountService.js';
import type { AccountDeletionResult, AccountsOptions, UserDocument } from './accounts.types.js';

export type ProfileUpdateResult = { ok: true; response: MeResponse } | { ok: false };

async function updateUser(
    options: AccountsOptions,
    db: Db,
    user: UserDocument,
    update: UpdateFilter<UserDocument>,
): Promise<ProfileUpdateResult> {
    const date = options.now ? options.now() : new Date();
    const updated = await db
        .collection<UserDocument>(usersCollectionName)
        .findOneAndUpdate(
            { _id: user._id },
            { ...update, $set: { ...update.$set, updatedAt: date } },
            { returnDocument: 'after' },
        );

    return updated ? { ok: true, response: toMeResponse(updated) } : { ok: false };
}

export function setAvatar(
    options: AccountsOptions,
    db: Db,
    user: UserDocument,
    avatar: AvatarId | null,
): Promise<ProfileUpdateResult> {
    return updateUser(options, db, user, { $set: { avatar } });
}

export function addFavorite(
    options: AccountsOptions,
    db: Db,
    user: UserDocument,
    gameId: string,
): Promise<ProfileUpdateResult> {
    return updateUser(options, db, user, { $addToSet: { favoriteGames: gameId } });
}

export function removeFavorite(
    options: AccountsOptions,
    db: Db,
    user: UserDocument,
    gameId: string,
): Promise<ProfileUpdateResult> {
    return updateUser(options, db, user, { $pull: { favoriteGames: gameId } });
}

export async function deleteAccount(
    db: Db,
    user: UserDocument,
    password: string,
): Promise<AccountDeletionResult> {
    if (!(await bcrypt.compare(password, user.passwordHash))) {
        return { ok: false, code: ApiErrorCodes.wrongPassword };
    }

    await db.collection<UserDocument>(usersCollectionName).deleteOne({ _id: user._id });

    return { ok: true };
}
