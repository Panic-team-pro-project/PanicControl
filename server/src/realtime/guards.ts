import type { Socket } from 'socket.io';
import { ErrorCodes } from 'common/events';
import { replyError } from './acks.js';
import type { RealtimeManager } from './realtimeManager.js';
import type { Sender } from './realtime.types.js';

export function requireSender(
    realtime: RealtimeManager,
    socket: Socket,
    ack: unknown,
): Sender | undefined {
    const sender = realtime.identify(socket);
    if (!sender) {
        replyError(ack, ErrorCodes.notInRoom);
    }

    return sender;
}

export function requireConsole(
    realtime: RealtimeManager,
    socket: Socket,
    ack: unknown,
): Sender | undefined {
    const sender = requireSender(realtime, socket, ack);
    if (sender && !sender.isConsole) {
        replyError(ack, ErrorCodes.notConsole);

        return undefined;
    }

    return sender;
}

export function requireConsoleInGame(
    realtime: RealtimeManager,
    socket: Socket,
    ack: unknown,
): Sender | undefined {
    const sender = requireConsole(realtime, socket, ack);
    if (sender && (sender.room.phase !== 'playing' || !sender.room.game)) {
        replyError(ack, ErrorCodes.noGameRunning);

        return undefined;
    }

    return sender;
}
