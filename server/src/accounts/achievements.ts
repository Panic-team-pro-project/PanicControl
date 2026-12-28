import { ObjectId, type Db } from 'mongodb';
import { usersCollectionName } from '../database/database.js';
import type { UserDocument } from './accounts.types.js';

export async function recordAchievement(
    db: Db,
    userId: string,
    gameId: string,
    achievementId: string,
    unlockedAt: Date,
): Promise<void> {
    if (!ObjectId.isValid(userId)) {
        return;
    }

    await db.collection<UserDocument>(usersCollectionName).updateOne(
        {
            _id: new ObjectId(userId),
            achievements: { $not: { $elemMatch: { gameId, achievementId } } },
        },
        {
            $push: { achievements: { gameId, achievementId, unlockedAt } },
            $set: { updatedAt: unlockedAt },
        },
    );
}
