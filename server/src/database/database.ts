import { MongoClient, type Collection, type Db } from 'mongodb';
import type { UserDocument } from '../accounts/accounts.types.js';

export const usersCollectionName = 'users';

export function usersCollection(db: Db): Collection<UserDocument> {
    return db.collection<UserDocument>(usersCollectionName);
}

const defaultServerSelectionTimeoutMs = 5000;

async function ensureUserIndexes(db: Db): Promise<void> {
    await db.collection(usersCollectionName).createIndexes([
        {
            name: 'nickname_unique',
            key: { nickname: 1 },
            unique: true,
            collation: { locale: 'en', strength: 2 },
        },
        { name: 'stats_bestScore', key: { 'stats.gameId': 1, 'stats.bestScore': -1 } },
        { name: 'stats_wins', key: { 'stats.gameId': 1, 'stats.wins': -1 } },
    ]);
}

function describeHost(url: string): string {
    try {
        return ` (${new URL(url).host})`;
    } catch {
        return '';
    }
}

export async function connectDatabase(
    url: string,
    options: { serverSelectionTimeoutMS?: number } = {},
): Promise<Db | null> {
    let client: MongoClient | undefined;

    try {
        client = new MongoClient(url, {
            serverSelectionTimeoutMS:
                options.serverSelectionTimeoutMS ?? defaultServerSelectionTimeoutMs,
        });
        await client.connect();
        const db = client.db();
        await ensureUserIndexes(db);

        return db;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.warn(
            `⚠️ MongoDB indisponible${describeHost(url)}: ${message}. Les comptes sont désactivés, le jeu en invité fonctionne.`,
        );
        await client?.close().catch(() => undefined);

        return null;
    }
}
