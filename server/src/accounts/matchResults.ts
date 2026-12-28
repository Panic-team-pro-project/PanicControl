import { ObjectId, type Db } from 'mongodb';
import { usersCollectionName } from '../database/database.js';
import type {
    GameStatsDocument,
    HistoryEntryDocument,
    MatchRecord,
    UserDocument,
} from './accounts.types.js';

const historyLimit = 50;

function buildEntry(gameId: string, record: MatchRecord, endedAt: Date): HistoryEntryDocument {
    return {
        gameId,
        endedAt,
        won: record.won,
        ...(record.score === undefined ? {} : { score: record.score }),
    };
}

function buildStats(gameId: string, record: MatchRecord, endedAt: Date): GameStatsDocument {
    return {
        gameId,
        played: 1,
        wins: record.won ? 1 : 0,
        ...(record.score === undefined ? {} : { bestScore: record.score }),
        lastPlayedAt: endedAt,
    };
}

async function updateExistingStats(
    db: Db,
    userId: ObjectId,
    gameId: string,
    record: MatchRecord,
    endedAt: Date,
): Promise<boolean> {
    const result = await db.collection<UserDocument>(usersCollectionName).updateOne(
        { _id: userId, 'stats.gameId': gameId },
        {
            $inc: { 'stats.$.played': 1, 'stats.$.wins': record.won ? 1 : 0 },
            ...(record.score === undefined ? {} : { $max: { 'stats.$.bestScore': record.score } }),
            $set: { 'stats.$.lastPlayedAt': endedAt, updatedAt: endedAt },
            $push: {
                history: { $each: [buildEntry(gameId, record, endedAt)], $slice: -historyLimit },
            },
        },
    );

    return result.matchedCount > 0;
}

async function insertNewStats(
    db: Db,
    userId: ObjectId,
    gameId: string,
    record: MatchRecord,
    endedAt: Date,
): Promise<boolean> {
    const result = await db.collection<UserDocument>(usersCollectionName).updateOne(
        { _id: userId, 'stats.gameId': { $ne: gameId } },
        {
            $push: {
                stats: buildStats(gameId, record, endedAt),
                history: { $each: [buildEntry(gameId, record, endedAt)], $slice: -historyLimit },
            },
            $set: { updatedAt: endedAt },
        },
    );

    return result.matchedCount > 0;
}

async function recordOne(
    db: Db,
    gameId: string,
    record: MatchRecord,
    endedAt: Date,
): Promise<void> {
    const userId = new ObjectId(record.userId);
    if (await updateExistingStats(db, userId, gameId, record, endedAt)) {
        return;
    }
    if (await insertNewStats(db, userId, gameId, record, endedAt)) {
        return;
    }

    await updateExistingStats(db, userId, gameId, record, endedAt);
}

export async function recordMatchResults(
    db: Db,
    gameId: string,
    records: MatchRecord[],
    endedAt: Date,
): Promise<void> {
    for (const record of records) {
        if (ObjectId.isValid(record.userId)) {
            await recordOne(db, gameId, record, endedAt);
        }
    }
}
