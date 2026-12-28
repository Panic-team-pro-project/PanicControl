import type { Server } from 'socket.io';
import { authenticate } from '../accounts/accountService.js';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import type { SocketAccount } from './realtime.types.js';

async function readAccount(
    accounts: AccountsOptions | undefined,
    token: unknown,
): Promise<SocketAccount | null> {
    if (typeof token !== 'string' || token.length === 0 || !accounts) {
        return null;
    }

    const db = accounts.getDb();
    if (!db || !accounts.jwtSecret) {
        return null;
    }

    const session = await authenticate(accounts, db, accounts.jwtSecret, `Bearer ${token}`);
    if (!session) {
        return null;
    }

    return {
        userId: session.user._id.toHexString(),
        nickname: session.user.nickname,
        avatar: session.user.avatar ?? null,
    };
}

export function registerAccountMiddleware(io: Server, accounts: AccountsOptions | undefined): void {
    io.use(async (socket, next) => {
        try {
            const account = await readAccount(accounts, socket.handshake.auth.token);
            if (account) {
                socket.data.account = account;
                console.log(`🔐 Compte lié à la connexion ${socket.id}`);
            }
        } catch {
            console.log(`⚠️ Jeton de compte illisible pour ${socket.id}, connexion en invité`);
        }
        next();
    });
}
