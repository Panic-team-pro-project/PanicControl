import { ObjectId, type Db } from 'mongodb';
import { usersCollection } from '../database/database.js';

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

    await usersCollection(db).updateOne(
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
