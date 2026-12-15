import type { Socket } from 'socket.io';
import { ClientEvents, ErrorCodes, ServerEvents } from 'common/events';
import type { GameInfo } from 'common/gameManifest';
import { type GameStoppedPayload, type GameStopReason, isGameStopReason } from 'common/gameStop';
import { isPlainObject } from 'common/validation';
import type { Room } from '../../rooms/room.js';
import { replyError, replyOk } from '../acks.js';
import { requireSender } from '../guards.js';
import type { RealtimeManager } from '../realtimeManager.js';

function startableGame(realtime: RealtimeManager, room: Room, ack: unknown): GameInfo | undefined {
    if (room.phase !== 'lobby') {
        return replyError(ack, ErrorCodes.gameAlreadyRunning);
    }

    const game = room.selectedGameId ? realtime.catalogue.get(room.selectedGameId) : undefined;
    if (!game) {
        return replyError(ack, ErrorCodes.noGameSelected);
    }
    if (room.players.length < game.minPlayers) {
        return replyError(
            ack,
            ErrorCodes.notEnoughPlayers,
            `This game needs at least ${game.minPlayers} players`,
        );
    }
    if (room.players.length > game.maxPlayers) {
        return replyError(
            ack,
            ErrorCodes.tooManyPlayers,
            `This game accepts at most ${game.maxPlayers} players`,
        );
    }

    return game;
}

function startGame(realtime: RealtimeManager, socket: Socket, ack: unknown): void {
    const sender = requireSender(realtime, socket, ack);
    if (!sender) {
        return;
    }

    if (!sender.player?.isHost) {
        return replyError(ack, ErrorCodes.notHost, 'Only the host can start a game');
    }

    const { room, roomCode } = sender;
    const game = startableGame(realtime, room, ack);
    if (!game) {
        return;
    }

    room.startGame(game);
    console.log(`🎮 Partie ${game.id} lancée dans le salon ${roomCode}`);
    realtime.io.to(roomCode).emit(ClientEvents.gameStarted, game);
    realtime.emitPlayers(room);
    replyOk(ack);
}

function parseStopReason(payload: unknown): GameStopReason | null {
    if (payload === undefined || payload === null) {
        return 'stopped';
    }
    if (!isPlainObject(payload)) {
        return null;
    }
    if (payload.reason === undefined) {
        return 'stopped';
    }

    return isGameStopReason(payload.reason) ? payload.reason : null;
}

function stopGame(realtime: RealtimeManager, socket: Socket, payload: unknown, ack: unknown): void {
    const sender = requireSender(realtime, socket, ack);
    if (!sender) {
        return;
    }
    if (!sender.isConsole && !sender.player?.isHost) {
        return replyError(
            ack,
            ErrorCodes.notHost,
            'Only the host or the console can stop the game',
        );
    }

    const reason = parseStopReason(payload);
    if (!reason || (!sender.isConsole && reason !== 'stopped')) {
        return replyError(ack, ErrorCodes.invalidPayload, 'Invalid stop reason');
    }

    const { room, roomCode } = sender;
    if (room.phase !== 'playing') {
        return replyError(ack, ErrorCodes.noGameRunning);
    }

    room.stopGame();
    console.log(`🛑 Partie arrêtée dans le salon ${roomCode} (${reason})`);
    const stopped: GameStoppedPayload = { reason };
    realtime.io.to(roomCode).emit(ClientEvents.gameStopped, stopped);
    realtime.emitPlayers(room);
    replyOk(ack);
}

export function registerGameHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.startGame, (_payload: unknown, ack?: unknown) =>
        startGame(realtime, socket, ack),
    );
    socket.on(ServerEvents.stopGame, (payload: unknown, ack?: unknown) =>
        stopGame(realtime, socket, payload, ack),
    );
}
