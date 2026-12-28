import {
    leaderboardSize,
    minGamesForWinRate,
    type LeaderboardEntry,
    type LeaderboardMode,
    type LeaderboardResponse,
} from 'common/leaderboard';
import type { AvatarId } from 'common/accounts';
import type { Db, Document, ObjectId } from 'mongodb';
import { usersCollectionName } from '../database/database.js';
import type { UserDocument } from './accounts.types.js';

interface RankedRow {
    _id: ObjectId;
    nickname: string;
    avatar?: AvatarId | null;
    played: number;
    wins: number;
    winRate: number | null;
    bestScore?: number;
    rank: number;
}

const scoreSort: Document = { bestScore: -1, lastPlayedAt: 1, nickname: 1, _id: 1 };
const winsSort: Document = {
    wins: -1,
    rateEligible: -1,
    winRate: -1,
    lastPlayedAt: 1,
    nickname: 1,
    _id: 1,
};

async function readMode(db: Db, gameId: string): Promise<LeaderboardMode> {
    const scored = await db
        .collection<UserDocument>(usersCollectionName)
        .findOne(
            { stats: { $elemMatch: { gameId, bestScore: { $exists: true } } } },
            { projection: { _id: 1 } },
        );

    return scored ? 'score' : 'wins';
}

function buildPipeline(gameId: string, mode: LeaderboardMode, userId: ObjectId): Document[] {
    return [
        { $match: { 'stats.gameId': gameId } },
        { $unwind: '$stats' },
        {
            $match: {
                'stats.gameId': gameId,
                ...(mode === 'score' ? { 'stats.bestScore': { $exists: true } } : {}),
            },
        },
        {
            $project: {
                nickname: 1,
                avatar: 1,
                played: '$stats.played',
                wins: '$stats.wins',
                bestScore: '$stats.bestScore',
                lastPlayedAt: '$stats.lastPlayedAt',
                winRate: {
                    $cond: [
                        { $gte: ['$stats.played', minGamesForWinRate] },
                        { $divide: ['$stats.wins', '$stats.played'] },
                        null,
                    ],
                },
                rateEligible: { $cond: [{ $gte: ['$stats.played', minGamesForWinRate] }, 1, 0] },
            },
        },
        { $sort: mode === 'score' ? scoreSort : winsSort },
        { $group: { _id: null, rows: { $push: '$$ROOT' } } },
        { $unwind: { path: '$rows', includeArrayIndex: 'position' } },
        {
            $replaceRoot: {
                newRoot: { $mergeObjects: ['$rows', { rank: { $add: ['$position', 1] } }] },
            },
        },
        {
            $facet: {
                top: [{ $limit: leaderboardSize }],
                me: [{ $match: { _id: userId } }],
            },
        },
    ];
}

function toEntry(row: RankedRow, userId: ObjectId): LeaderboardEntry {
    return {
        rank: row.rank,
        nickname: row.nickname,
        avatar: row.avatar ?? null,
        played: row.played,
        wins: row.wins,
        winRate: row.winRate,
        ...(row.bestScore === undefined || row.bestScore === null
            ? {}
            : { bestScore: row.bestScore }),
        isMe: row._id.equals(userId),
    };
}

export async function getLeaderboard(
    db: Db,
    gameId: string,
    userId: ObjectId,
): Promise<LeaderboardResponse> {
    const mode = await readMode(db, gameId);
    const [facet] = await db
        .collection<UserDocument>(usersCollectionName)
        .aggregate<{ top: RankedRow[]; me: RankedRow[] }>(buildPipeline(gameId, mode, userId))
        .toArray();
    const me = facet?.me[0];

    return {
        gameId,
        mode,
        entries: (facet?.top ?? []).map((row) => toEntry(row, userId)),
        me: me ? toEntry(me, userId) : null,
    };
}
