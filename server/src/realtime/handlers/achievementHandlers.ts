import type { Socket } from 'socket.io';
import { parseUnlockAchievementPayload } from 'common/achievements';
import { ErrorCodes, ServerEvents } from 'common/events';
import { recordAchievement } from '../../accounts/achievements.js';
import { replyError, replyOk } from '../acks.js';
import { requireConsoleInGame } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

async function persist(
    realtime: RealtimeManager,
    userId: string,
    gameId: string,
    achievementId: string,
): Promise<void> {
    const db = realtime.accounts?.getDb() ?? null;
    if (!db) {
        console.warn('⚠️ Base de données indisponible : succès non enregistré');

        return;
    }

    try {
        const unlockedAt = realtime.accounts?.now?.() ?? new Date();
        await recordAchievement(db, userId, gameId, achievementId, unlockedAt);
    } catch (error) {
        console.warn('⚠️ Échec de l’enregistrement du succès', error);
    }
}

async function unlockAchievement(
    realtime: RealtimeManager,
    socket: Socket,
    payload: unknown,
    ack: unknown,
): Promise<void> {
    const sender = requireConsoleInGame(realtime, socket, ack);
    const room = sender?.room;
    const game = room?.game;
    if (!room || !game) {
        return;
    }

    const parsed = parseUnlockAchievementPayload(payload);
    if (!parsed) {
        return replyError(ack, ErrorCodes.invalidPayload, 'Invalid achievement');
    }

    const player = room.findPlayer(parsed.playerId);
    if (!player) {
        return replyError(ack, ErrorCodes.playerNotFound);
    }
    if (!game.achievements?.some((achievement) => achievement.id === parsed.achievementId)) {
        return replyError(ack, ErrorCodes.unknownAchievement);
    }
    if (player.account) {
        await persist(realtime, player.account.userId, game.id, parsed.achievementId);
    }

    replyOk(ack);
}

export function registerAchievementHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.unlockAchievement, (payload: unknown, ack?: unknown) => {
        void unlockAchievement(realtime, socket, payload, ack);
    });
}
