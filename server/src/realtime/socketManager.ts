import type { Server, Socket } from 'socket.io';
import type { AccountsOptions } from '../accounts/accounts.types.js';
import type { Catalogue } from '../games/catalogue.js';
import { RoomManager } from '../rooms/roomManager.js';
import { registerAccountMiddleware } from './accountMiddleware.js';
import { registerAchievementHandlers } from './handlers/achievementHandlers.js';
import { registerCatalogueHandlers } from './handlers/catalogueHandlers.js';
import { registerConsoleHandlers } from './handlers/consoleHandlers.js';
import { registerControllerLayoutHandlers } from './handlers/controllerLayoutHandlers.js';
import { registerDisconnectHandlers } from './handlers/disconnectHandlers.js';
import { registerGameHandlers } from './handlers/gameHandlers.js';
import { registerGameResultHandlers } from './handlers/gameResultHandlers.js';
import { registerJoinHandlers } from './handlers/joinHandlers.js';
import { registerLatencyHandlers } from './handlers/latencyHandlers.js';
import { registerMessageHandlers } from './handlers/messageHandlers.js';
import { registerPlayerLabelHandlers } from './handlers/playerLabelHandlers.js';
import { RealtimeManager } from './realtimeManager.js';

type RegisterHandlers = (socket: Socket, realtime: RealtimeManager) => void;

const handlerGroups: RegisterHandlers[] = [
    registerConsoleHandlers,
    registerJoinHandlers,
    registerDisconnectHandlers,
    registerCatalogueHandlers,
    registerGameHandlers,
    registerMessageHandlers,
    registerPlayerLabelHandlers,
    registerControllerLayoutHandlers,
    registerGameResultHandlers,
    registerAchievementHandlers,
    registerLatencyHandlers,
];

export class SocketManager {
    private readonly realtime: RealtimeManager;

    constructor(io: Server, catalogue: Catalogue, accounts?: AccountsOptions) {
        this.realtime = new RealtimeManager(io, new RoomManager(io), catalogue, accounts);
        registerAccountMiddleware(io, accounts);
        io.on('connection', (socket: Socket) => {
            console.log(`🟢 Un client connecté : ${socket.id}`);
            for (const register of handlerGroups) {
                register(socket, this.realtime);
            }
        });
    }
}
