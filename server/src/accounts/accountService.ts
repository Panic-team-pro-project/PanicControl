import bcrypt from 'bcryptjs';
import { ApiErrorCodes } from 'common/accounts';
import type { MeResponse } from 'common/accounts';
import { ObjectId, type Collection, type Db } from 'mongodb';
import { usersCollectionName } from '../database/database.js';
import type {
    AccountsOptions,
    AuthResult,
    Credentials,
    SessionClaims,
    UserDocument,
} from './accounts.types.js';
import { signSessionToken, verifySessionToken } from './sessionTokens.js';

const nicknameCollation = { locale: 'en', strength: 2 } as const;
const duplicateKeyCode = 11000;
const dummyHashes = new Map<number, Promise<string>>();

// simulate valid pseudo to avoid timing attacks on login
export function getDummyHash(cost: number): Promise<string> {
    let hash = dummyHashes.get(cost);
    if (!hash) {
        hash = bcrypt.hash('panic-control-dummy-password', cost);
        dummyHashes.set(cost, hash);
        hash.catch(() => dummyHashes.delete(cost));
    }

    return hash;
}

function users(db: Db): Collection<UserDocument> {
    return db.collection<UserDocument>(usersCollectionName);
}

function now(options: AccountsOptions): Date {
    return options.now ? options.now() : new Date();
}

async function startSession(
    options: AccountsOptions,
    secret: string,
    user: UserDocument,
): Promise<AuthResult> {
    const { token, expiresAt } = await signSessionToken(
        secret,
        { sub: user._id.toHexString(), ver: user.sessionVersion },
        now(options),
        options.sessionTtlSeconds,
    );

    return {
        ok: true,
        response: {
            token,
            expiresAt: expiresAt.toISOString(),
            user: { id: user._id.toHexString(), nickname: user.nickname },
        },
    };
}

function isDuplicateKey(error: unknown): boolean {
    return (
        typeof error === 'object' &&
        error !== null &&
        (error as { code?: unknown }).code === duplicateKeyCode
    );
}

export async function registerAccount(
    options: AccountsOptions,
    db: Db,
    secret: string,
    credentials: Credentials,
): Promise<AuthResult> {
    const passwordHash = await bcrypt.hash(credentials.password, options.bcryptCost);
    const date = now(options);
    const user: UserDocument = {
        _id: new ObjectId(),
        nickname: credentials.nickname,
        passwordHash,
        sessionVersion: 0,
        favoriteGames: [],
        history: [],
        stats: [],
        achievements: [],
        createdAt: date,
        updatedAt: date,
    };

    try {
        await users(db).insertOne(user);
    } catch (error) {
        if (isDuplicateKey(error)) {
            return { ok: false, code: ApiErrorCodes.nicknameTaken };
        }
        throw error;
    }

    return startSession(options, secret, user);
}

export async function loginAccount(
    options: AccountsOptions,
    db: Db,
    secret: string,
    credentials: Credentials,
): Promise<AuthResult> {
    const user = await users(db).findOne(
        { nickname: credentials.nickname },
        { collation: nicknameCollation },
    );
    const matches = await bcrypt.compare(
        credentials.password,
        user?.passwordHash ?? (await getDummyHash(options.bcryptCost)),
    );

    if (!user || !matches) {
        return { ok: false, code: ApiErrorCodes.invalidCredentials };
    }

    return startSession(options, secret, user);
}

export function readBearerToken(header: string | undefined): string | null {
    const match = /^bearer +(\S+)$/i.exec(header ?? '');

    return match?.[1] ?? null;
}

export async function authenticate(
    options: AccountsOptions,
    db: Db,
    secret: string,
    header: string | undefined,
): Promise<{ user: UserDocument; claims: SessionClaims } | null> {
    const token = readBearerToken(header);
    if (!token) {
        return null;
    }

    const claims = await verifySessionToken(secret, token, now(options));
    if (!claims || !ObjectId.isValid(claims.sub) || claims.sub.length !== 24) {
        return null;
    }

    const user = await users(db).findOne({ _id: new ObjectId(claims.sub) });
    if (!user || user.sessionVersion !== claims.ver) {
        return null;
    }

    return { user, claims };
}

export async function logoutAccount(
    options: AccountsOptions,
    db: Db,
    session: { user: UserDocument; claims: SessionClaims },
): Promise<void> {
    await users(db).updateOne(
        { _id: session.user._id, sessionVersion: session.claims.ver },
        { $inc: { sessionVersion: 1 }, $set: { updatedAt: now(options) } },
    );
}

export function toMeResponse(user: UserDocument): MeResponse {
    return {
        user: {
            id: user._id.toHexString(),
            nickname: user.nickname,
            createdAt: user.createdAt.toISOString(),
            avatar: user.avatar ?? null,
            favoriteGames: user.favoriteGames,
            history: (user.history ?? []).map((entry) => ({
                gameId: entry.gameId,
                endedAt: entry.endedAt.toISOString(),
                won: entry.won,
                ...(entry.score === undefined ? {} : { score: entry.score }),
            })),
            stats: (user.stats ?? []).map((stats) => ({
                gameId: stats.gameId,
                played: stats.played,
                wins: stats.wins,
                ...(stats.bestScore === undefined ? {} : { bestScore: stats.bestScore }),
                lastPlayedAt: stats.lastPlayedAt.toISOString(),
            })),
            achievements: (user.achievements ?? []).map((unlocked) => ({
                gameId: unlocked.gameId,
                achievementId: unlocked.achievementId,
                unlockedAt: unlocked.unlockedAt.toISOString(),
            })),
        },
    };
}
