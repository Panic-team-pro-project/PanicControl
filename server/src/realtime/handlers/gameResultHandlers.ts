import type { Socket } from 'socket.io';
import { ErrorCodes, ServerEvents } from 'common/events';
import { parseEndGamePayload } from 'common/gameResults';
import { now } from '../../accounts/accountService.js';
import { recordMatchResults } from '../../accounts/matchResults.js';
import type { MatchRecord } from '../../accounts/accounts.types.js';
import { replyError, replyOk } from '../acks.js';
import { requireConsoleInGame } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

async function persist(
    realtime: RealtimeManager,
    gameId: string,
    records: MatchRecord[],
): Promise<void> {
    if (records.length === 0) {
        return;
    }

    const db = realtime.accounts?.getDb() ?? null;
    if (!db) {
        console.warn('⚠️ Base de données indisponible : résultats de la partie non enregistrés');

        return;
    }

    try {
        await recordMatchResults(db, gameId, records, now(realtime.accounts));
    } catch (error) {
        console.warn('⚠️ Échec de l’enregistrement des résultats de la partie', error);
    }
}

async function endGame(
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

    const parsed = parseEndGamePayload(payload);
    if (!parsed) {
        return replyError(ack, ErrorCodes.invalidPayload, 'Invalid game results');
    }
    if (parsed.results.some((result) => !room.findPlayer(result.playerId))) {
        return replyError(ack, ErrorCodes.playerNotFound);
    }

    const records: MatchRecord[] = [];
    for (const result of parsed.results) {
        const account = room.findPlayer(result.playerId)?.account;
        if (account) {
            records.push({
                userId: account.userId,
                won: result.won,
                ...(result.score === undefined ? {} : { score: result.score }),
            });
        }
    }

    await persist(realtime, game.id, records);
    replyOk(ack);
}

export function registerGameResultHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.endGame, (payload: unknown, ack?: unknown) => {
        void endGame(realtime, socket, payload, ack);
    });
}
