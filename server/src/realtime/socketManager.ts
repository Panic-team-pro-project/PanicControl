import type { Server, Socket } from 'socket.io';
import { RoomManager } from './roomManager.js';
import { generatePlayerId } from '../core/utils.js';
import { Player } from './player.js';
import { ClientEvents, type ErrorCode, ErrorCodes, ServerEvents } from 'common/events';
import { type GameStoppedPayload, type GameStopReason, isGameStopReason } from 'common/gameStop';
import {
    checkControllerAction,
    type Direction,
    directions,
    parseControllerLayout,
} from 'common/controllerLayout';
import { validatePlayerName } from '../core/pseudoFilter.js';
import type { Room } from './room.js';
import type { Catalogue } from '../games/catalogue.js';
import type { GameInfo } from 'common/gameManifest';
import {
    checkLabel,
    checkMessageData,
    checkMessageType,
    isPlainObject,
} from '../core/messagePayload.js';
import { LATENCY_PINGS_PER_SECOND, createRateLimiter } from '../core/rateLimiter.js';

type RateLimiter = ReturnType<typeof createRateLimiter>;

type Ack = (
    response: { ok: true } | { ok: false; error: { code: ErrorCode; message: string } },
) => void;

interface Sender {
    room: Room;
    roomCode: string;
    isConsole: boolean;
    player: Player | undefined;
}

export class SocketManager {
    private io: Server;
    private roomManager: RoomManager;
    private catalogue: Catalogue;

    constructor(io: Server, catalogue: Catalogue) {
        this.io = io;
        this.catalogue = catalogue;
        this.roomManager = new RoomManager(io);
        this.initListeners();
    }

    private initListeners(): void {
        this.io.on('connection', (socket: Socket) => {
            console.log(`🟢 Un client connecté : ${socket.id}`);

            this.handleCreateRoom(socket);
            this.handleReconnectToRoom(socket);
            this.handleJoinRoom(socket);
            this.handleDisconnect(socket);
            this.handleNavigateCatalogue(socket);
            this.handleStartGame(socket);
            this.handleStopGame(socket);
            this.handleSendAction(socket);
            this.handleBroadcastMessage(socket);
            this.handleSendPrivateMessage(socket);
            this.handleSetPlayerLabel(socket, ServerEvents.setPlayerRole, 'role');
            this.handleSetPlayerLabel(socket, ServerEvents.setPlayerStatus, 'status');
            this.handleSetControllerLayout(socket);
            this.handleLatency(socket);
        });
    }

    private handleCreateRoom(socket: Socket): void {
        socket.on(ServerEvents.createRoom, () => {
            const roomCode = this.roomManager.generateUniqueRoomCode();
            const room = this.roomManager.createRoom(roomCode, socket.id);
            room.selectedGameId = this.catalogue.list()[0]?.id ?? null;

            socket.join(roomCode);
            socket.data.roomCode = roomCode;
            socket.data.isHost = false;

            console.log(`📺 Salon créé : ${roomCode} par l'hôte ${socket.id}`);
            socket.emit(ClientEvents.roomCreated, { roomCode });
            this.emitCatalogue(socket, room);
        });
    }

    private handleReconnectToRoom(socket: Socket): void {
        socket.on(ServerEvents.reconnectToRoom, (roomCode: unknown) => {
            if (typeof roomCode !== 'string') {
                socket.emit(ClientEvents.error, { message: 'Invalid payload' });
                return;
            }
            const room = this.roomManager.getRoom(roomCode);
            if (!room) {
                console.log(`❌ Salon introuvable pour la reconnexion : ${roomCode}`);
                socket.emit(ClientEvents.error, { message: 'Room not found for reconnection' });
                return;
            }

            if (!room.isConnected) {
                room.roomSocketId = socket.id;
                room.isConnected = true;

                room.resetDisconnectTimer();

                socket.join(roomCode);
                socket.data.roomCode = roomCode;
                socket.data.isHost = true;

                console.log(
                    `✅ Console reconnectée avec succès sur le salon ${roomCode} (Nouveau socket: ${socket.id})`,
                );

                socket.emit(ClientEvents.reconnectedToRoom, { roomCode });
                socket.emit(ClientEvents.updatePlayers, room.getPlayersInfos());
                this.emitCatalogue(socket, room);
                if (room.phase === 'playing' && room.game) {
                    socket.emit(ClientEvents.gameStarted, room.game);
                }
                this.io
                    .to(roomCode)
                    .emit(ClientEvents.consoleReconnected, { message: 'Console is back online' });
            } else {
                console.log(
                    `⚠️ Tentative de reconnexion sur le salon ${roomCode}, mais l'hôte est déjà connecté.`,
                );
                socket.emit(ClientEvents.error, { message: 'Room is already connected' });
            }
        });
    }

    private emitPlayers(room: Room): void {
        this.io.to(room.roomSocketId).emit(ClientEvents.updatePlayers, room.getPlayersInfos());
    }

    private emitCatalogue(socket: Socket, room: Room): void {
        socket.emit(ClientEvents.catalogue, {
            games: this.catalogue.list(),
            selectedGameId: room.selectedGameId,
        });
    }

    private emitPlayerView(socket: Socket, room: Room, player: Player): void {
        if (room.phase === 'playing' && room.game) {
            socket.emit(ClientEvents.gameStarted, room.game);
            socket.emit(ClientEvents.playerState, { role: player.role, status: player.status });
            const layout = room.layoutFor(player);
            if (layout) {
                socket.emit(ClientEvents.controllerLayout, { layout });
            }
        } else {
            socket.emit(ClientEvents.catalogueSelection, {
                selectedGame: this.selectedGame(room),
            });
        }
    }

    private selectedGame(room: Room): GameInfo | null {
        return room.selectedGameId === null
            ? null
            : (this.catalogue.get(room.selectedGameId) ?? null);
    }

    private identify(socket: Socket): Sender | undefined {
        const roomCode: unknown = socket.data.roomCode;
        if (typeof roomCode !== 'string') {
            return undefined;
        }

        const room = this.roomManager.getRoom(roomCode);
        if (!room) {
            return undefined;
        }

        const isConsole = room.roomSocketId === socket.id;
        const player = room.players.find((p) => p.socketId === socket.id);
        if (!isConsole && !player) {
            return undefined;
        }

        return { room, roomCode, isConsole, player };
    }

    private reply(ack: unknown, code?: ErrorCode, message?: string): void {
        if (typeof ack !== 'function') {
            return;
        }

        (ack as Ack)(
            code ? { ok: false, error: { code, message: message ?? code } } : { ok: true },
        );
    }

    private ignore(event: string, reason: string): void {
        console.warn(`⚠️ ${event} ignoré : ${reason}`);
    }

    private handleNavigateCatalogue(socket: Socket): void {
        socket.on(ServerEvents.navigateCatalogue, (payload: unknown) => {
            const sender = this.identify(socket);
            if (!sender?.player?.isHost || sender.room.phase !== 'lobby') {
                this.ignore(ServerEvents.navigateCatalogue, 'not allowed');
                return;
            }
            const direction = isPlainObject(payload) ? payload.direction : undefined;
            if (!directions.some((d) => d === direction)) {
                this.ignore(ServerEvents.navigateCatalogue, 'invalid direction');
                return;
            }

            const { room, roomCode } = sender;
            const ids = this.catalogue.list().map((game) => game.id);
            if (room.moveSelection(direction as Direction, ids)) {
                this.io.to(roomCode).emit(ClientEvents.catalogueSelection, {
                    selectedGame: this.selectedGame(room),
                });
            }
        });
    }

    private handleStartGame(socket: Socket): void {
        socket.on(ServerEvents.startGame, (_payload: unknown, ack?: unknown) => {
            const sender = this.identify(socket);
            if (!sender) {
                return this.reply(ack, ErrorCodes.notInRoom, 'You are not in a room');
            }

            const { room, roomCode } = sender;
            if (!sender.player?.isHost) {
                return this.reply(ack, ErrorCodes.notHost, 'Only the host can start a game');
            }
            if (room.phase !== 'lobby') {
                return this.reply(ack, ErrorCodes.gameAlreadyRunning, 'A game is already running');
            }

            const manifest = room.selectedGameId
                ? this.catalogue.get(room.selectedGameId)
                : undefined;
            if (!manifest) {
                return this.reply(ack, ErrorCodes.noGameSelected, 'No game is selected');
            }
            if (room.players.length < manifest.minPlayers) {
                return this.reply(
                    ack,
                    ErrorCodes.notEnoughPlayers,
                    `This game needs at least ${manifest.minPlayers} players`,
                );
            }
            if (room.players.length > manifest.maxPlayers) {
                return this.reply(
                    ack,
                    ErrorCodes.tooManyPlayers,
                    `This game accepts at most ${manifest.maxPlayers} players`,
                );
            }

            room.startGame(manifest);
            console.log(`🎮 Partie ${manifest.id} lancée dans le salon ${roomCode}`);
            this.io.to(roomCode).emit(ClientEvents.gameStarted, manifest);
            this.emitPlayers(room);
            this.reply(ack);
        });
    }

    private handleStopGame(socket: Socket): void {
        socket.on(ServerEvents.stopGame, (payload: unknown, ack?: unknown) => {
            const sender = this.identify(socket);
            if (!sender) {
                return this.reply(ack, ErrorCodes.notInRoom, 'You are not in a room');
            }

            const { room, roomCode } = sender;
            if (!sender.isConsole && !sender.player?.isHost) {
                return this.reply(
                    ack,
                    ErrorCodes.notHost,
                    'Only the host or the console can stop the game',
                );
            }

            const reason = this.parseStopReason(payload);
            if (!reason || (!sender.isConsole && reason !== 'stopped')) {
                return this.reply(ack, ErrorCodes.invalidPayload, 'Invalid stop reason');
            }
            if (room.phase !== 'playing') {
                return this.reply(ack, ErrorCodes.noGameRunning, 'No game is running');
            }

            room.stopGame();
            console.log(`🛑 Partie arrêtée dans le salon ${roomCode} (${reason})`);
            const stopped: GameStoppedPayload = { reason };
            this.io.to(roomCode).emit(ClientEvents.gameStopped, stopped);
            this.emitPlayers(room);
            this.reply(ack);
        });
    }

    private parseStopReason(payload: unknown): GameStopReason | null {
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

    private handleSendAction(socket: Socket): void {
        socket.on(ServerEvents.sendAction, (payload: unknown) => {
            const sender = this.identify(socket);
            const player = sender?.player;
            if (!sender || !player?.isConnected || sender.room.phase !== 'playing') {
                this.ignore(ServerEvents.sendAction, 'not allowed');
                return;
            }

            const message = this.readMessage(payload);
            if (!message || !sender.room.isConnected) {
                this.ignore(ServerEvents.sendAction, 'invalid payload or console offline');
                return;
            }

            const verdict = checkControllerAction(
                sender.room.layoutFor(player),
                message.type,
                message.data,
            );
            if (verdict === 'invalid') {
                this.ignore(ServerEvents.sendAction, 'action does not match the controller layout');
                return;
            }

            this.io.to(sender.room.roomSocketId).emit(ClientEvents.playerAction, {
                playerId: player.playerId,
                type: message.type,
                data: message.data,
            });
        });
    }

    private handleBroadcastMessage(socket: Socket): void {
        socket.on(ServerEvents.broadcastMessage, (payload: unknown) => {
            const sender = this.identify(socket);
            if (!sender?.isConsole || sender.room.phase !== 'playing') {
                this.ignore(ServerEvents.broadcastMessage, 'not allowed');
                return;
            }
            const message = this.readMessage(payload);
            if (!message) {
                this.ignore(ServerEvents.broadcastMessage, 'invalid payload');
                return;
            }

            socket.to(sender.roomCode).emit(ClientEvents.gameMessage, {
                type: message.type,
                data: message.data,
                isPrivate: false,
            });
        });
    }

    private handleSendPrivateMessage(socket: Socket): void {
        socket.on(ServerEvents.sendPrivateMessage, (payload: unknown, ack?: unknown) => {
            const sender = this.identify(socket);
            if (!sender) {
                return this.reply(ack, ErrorCodes.notInRoom, 'You are not in a room');
            }
            if (!sender.isConsole) {
                return this.reply(ack, ErrorCodes.notConsole, 'Only the console can do this');
            }
            if (sender.room.phase !== 'playing') {
                return this.reply(ack, ErrorCodes.noGameRunning, 'No game is running');
            }
            const message = this.readMessage(payload);
            const playerId = isPlainObject(payload) ? payload.playerId : undefined;
            if (!message || typeof playerId !== 'string') {
                return this.reply(ack, ErrorCodes.invalidPayload, 'Invalid message payload');
            }
            const player = sender.room.findPlayer(playerId);
            if (!player) {
                return this.reply(ack, ErrorCodes.playerNotFound, 'Player not found');
            }
            if (!player.isConnected) {
                return this.reply(ack, ErrorCodes.playerDisconnected, 'Player is disconnected');
            }

            this.io.to(player.socketId).emit(ClientEvents.gameMessage, {
                type: message.type,
                data: message.data,
                isPrivate: true,
            });
            this.reply(ack);
        });
    }

    private handleSetPlayerLabel(socket: Socket, event: string, field: 'role' | 'status'): void {
        socket.on(event, (payload: unknown, ack?: unknown) => {
            const sender = this.identify(socket);
            if (!sender) {
                return this.reply(ack, ErrorCodes.notInRoom, 'You are not in a room');
            }
            if (!sender.isConsole) {
                return this.reply(ack, ErrorCodes.notConsole, 'Only the console can do this');
            }
            if (sender.room.phase !== 'playing') {
                return this.reply(ack, ErrorCodes.noGameRunning, 'No game is running');
            }
            const playerId = isPlainObject(payload) ? payload.playerId : undefined;
            const label = checkLabel(isPlainObject(payload) ? payload[field] : undefined);
            if (typeof playerId !== 'string' || !label.ok) {
                return this.reply(ack, ErrorCodes.invalidPayload, `Invalid ${field} payload`);
            }
            const player = sender.room.findPlayer(playerId);
            if (!player) {
                return this.reply(ack, ErrorCodes.playerNotFound, 'Player not found');
            }

            player[field] = label.value;
            if (player.isConnected) {
                this.io
                    .to(player.socketId)
                    .emit(ClientEvents.playerState, { role: player.role, status: player.status });
            }
            this.emitPlayers(sender.room);
            this.reply(ack);
        });
    }

    private handleSetControllerLayout(socket: Socket): void {
        socket.on(ServerEvents.setControllerLayout, (payload: unknown, ack?: unknown) => {
            const sender = this.identify(socket);
            if (!sender) {
                return this.reply(ack, ErrorCodes.notInRoom, 'You are not in a room');
            }
            if (!sender.isConsole) {
                return this.reply(ack, ErrorCodes.notConsole, 'Only the console can do this');
            }
            const { room } = sender;
            if (room.phase !== 'playing' || !room.game) {
                return this.reply(ack, ErrorCodes.noGameRunning, 'No game is running');
            }

            const layout = isPlainObject(payload) ? parseControllerLayout(payload.layout) : null;
            const playerId = isPlainObject(payload) ? payload.playerId : undefined;
            if (
                !layout ||
                (playerId !== undefined && (typeof playerId !== 'string' || playerId === ''))
            ) {
                return this.reply(ack, ErrorCodes.invalidPayload, 'Invalid controller layout');
            }
            const allowed: readonly string[] = room.game.controllerComponents;
            if (layout.components.some((component) => !allowed.includes(component.type))) {
                return this.reply(
                    ack,
                    ErrorCodes.componentNotAllowed,
                    'A component is not declared by the game',
                );
            }

            if (playerId === undefined) {
                room.setGlobalControllerLayout(layout);
                room.players
                    .filter((player) => player.isConnected)
                    .forEach((player) =>
                        this.io.to(player.socketId).emit(ClientEvents.controllerLayout, { layout }),
                    );

                return this.reply(ack);
            }

            const target = room.findPlayer(playerId);
            if (!target) {
                return this.reply(ack, ErrorCodes.playerNotFound, 'Player not found');
            }
            target.controllerLayout = layout;
            if (target.isConnected) {
                this.io.to(target.socketId).emit(ClientEvents.controllerLayout, { layout });
            }
            this.reply(ack);
        });
    }

    private handleLatency(socket: Socket): void {
        const data = socket.data as { latencyLimiter?: RateLimiter };
        const allowed = (): boolean => {
            data.latencyLimiter ??= createRateLimiter(LATENCY_PINGS_PER_SECOND);

            return data.latencyLimiter.consumeToken();
        };
        const readPingId = (payload: unknown): number | undefined => {
            const pingId = isPlainObject(payload) ? payload.pingId : undefined;

            return typeof pingId === 'number' && Number.isSafeInteger(pingId) && pingId >= 0
                ? pingId
                : undefined;
        };

        socket.on(ServerEvents.pingServer, (_payload: unknown, ack?: unknown) => {
            if (!allowed()) {
                return;
            }

            this.reply(ack);
        });

        socket.on(ServerEvents.pingPlayer, (payload: unknown, ack?: unknown) => {
            if (!allowed()) {
                return;
            }

            const sender = this.identify(socket);
            if (!sender) {
                return this.reply(ack, ErrorCodes.notInRoom, 'You are not in a room');
            }

            if (!sender.isConsole) {
                return this.reply(ack, ErrorCodes.notConsole, 'Only the console can do this');
            }

            const pingId = readPingId(payload);
            const playerId = isPlainObject(payload) ? payload.playerId : undefined;
            if (pingId === undefined || typeof playerId !== 'string') {
                return this.reply(ack, ErrorCodes.invalidPayload, 'Invalid ping payload');
            }

            const player = sender.room.findPlayer(playerId);
            if (!player) {
                return this.reply(ack, ErrorCodes.playerNotFound, 'Player not found');
            }

            if (!player.isConnected) {
                return this.reply(ack, ErrorCodes.playerDisconnected, 'Player is disconnected');
            }

            this.io.to(player.socketId).emit(ClientEvents.latencyPing, { pingId });
            this.reply(ack);
        });

        socket.on(ServerEvents.answerPing, (payload: unknown) => {
            if (!allowed()) {
                return;
            }

            const sender = this.identify(socket);
            if (!sender || sender.isConsole || !sender.player?.isConnected) {
                return;
            }

            const pingId = readPingId(payload);
            if (pingId === undefined) {
                return;
            }

            this.io.to(sender.room.roomSocketId).emit(ClientEvents.latencyPong, {
                playerId: sender.player.playerId,
                pingId,
            });
        });
    }

    private readMessage(payload: unknown): { type: string; data: unknown } | undefined {
        if (!isPlainObject(payload)) return undefined;
        const type = checkMessageType(payload.type);
        const data = checkMessageData(payload.data);
        if (!type.ok || !data.ok) return undefined;
        return { type: type.value, data: data.value };
    }

    private isReconnection(playerId: string, players: Player[]): boolean {
        return players.some((player) => player.playerId === playerId);
    }

    private reconnectPlayer(
        socket: Socket,
        playerId: string,
        playerName: string,
        players: Player[],
    ): Player | undefined {
        const player = players.find((p) => p.playerId === playerId);

        if (!player) {
            console.log(`❌ Joueur introuvable pour la reconnexion : ${playerId}`);
            socket.emit(ClientEvents.error, { message: 'Player not found for reconnection' });
            return undefined;
        }
        if (player.isConnected) {
            console.log(`❌ Reconnexion refusée, joueur déjà connecté : ${playerId}`);
            socket.emit(ClientEvents.error, { message: 'This player is already connected.' });
            return undefined;
        }
        console.log(`🔄 Joueur ${player.name} (${socket.id}) s'est reconnecté avec succès.`);
        player.socketId = socket.id;
        player.isConnected = true;
        player.name = playerName;
        player.resetDisconnectTimer();

        return player;
    }

    private connectPlayer(
        socket: Socket,
        playerName: string,
        playerId: string,
        room: Room,
        roomCode: string,
        isHost: boolean = false,
    ): Player | undefined {
        const player = new Player(socket.id, playerId, playerName, isHost);

        if (!room.addPlayer(player)) {
            console.log(`⚠️ Salon complet : ${roomCode}`);
            socket.emit(ClientEvents.error, { message: 'Room is full' });
            return undefined;
        }

        return player;
    }

    private handleJoinRoom(socket: Socket): void {
        socket.on(
            ServerEvents.joinRoom,
            (roomCode: unknown, playerName: unknown, playerId?: unknown) => {
                if (
                    typeof roomCode !== 'string' ||
                    typeof playerName !== 'string' ||
                    (playerId !== undefined && typeof playerId !== 'string')
                ) {
                    socket.emit(ClientEvents.error, { message: 'Invalid payload' });
                    return;
                }
                const room = this.roomManager.getRoom(roomCode);
                if (!room) {
                    console.log(`❌ Salon introuvable : ${roomCode}`);
                    socket.emit(ClientEvents.error, { message: 'Room not found' });
                    return;
                }

                if (!validatePlayerName(playerName)) {
                    console.log(`❌ Nom de joueur invalide : ${playerName}`);
                    socket.emit(ClientEvents.error, { message: 'Invalid player name' });
                    return;
                }

                const newPlayerId = playerId || generatePlayerId();
                console.log(
                    `🔑 Tentative de connexion du joueur ${playerName} (${socket.id}) au salon ${roomCode} newPlayerId: ${newPlayerId}`,
                );

                let player: Player | undefined;
                if (this.isReconnection(newPlayerId, room.players)) {
                    player = this.reconnectPlayer(socket, newPlayerId, playerName, room.players);
                    socket.data.isHost = player?.isHost || false;
                } else {
                    if (room.players.length === 0) {
                        console.log(
                            `⚠️ Le salon ${roomCode} est vide. Le joueur ${playerName} (${socket.id}) devient l'hôte.`,
                        );
                        socket.data.isHost = true;
                        player = this.connectPlayer(
                            socket,
                            playerName,
                            newPlayerId,
                            room,
                            roomCode,
                            true,
                        );
                    } else {
                        socket.data.isHost = false;
                        player = this.connectPlayer(
                            socket,
                            playerName,
                            newPlayerId,
                            room,
                            roomCode,
                        );
                    }
                }

                if (!player) {
                    return;
                }

                socket.join(roomCode);
                socket.data.roomCode = roomCode;
                socket.data.playerId = player.playerId;

                console.log(`📱 Joueur ${playerName} (${socket.id}) a rejoint ${roomCode}`);
                socket.emit(ClientEvents.playerJoined, {
                    playerId: player.playerId,
                    isHost: player.isHost,
                });
                this.emitPlayerView(socket, room, player);

                this.emitPlayers(room);
            },
        );
    }

    private consoleGraceTime(room: Room, roomCode: string, socketId: string): boolean {
        if (room.roomSocketId === socketId) {
            room.isConnected = false;
            console.log(
                `⚠️ L'hôte du salon ${roomCode} s'est déconnecté. Le salon est maintenant inactif.`,
            );

            this.io
                .to(roomCode)
                .emit(ClientEvents.consoleDisconnected, { message: 'Console disconnected' });

            room.disconnectTimer = setTimeout(() => {
                if (room.isConnected) {
                    console.log(`✅ L'hôte du salon ${roomCode} s'est reconnecté à temps.`);
                    return;
                }

                this.roomManager.removeRoom(roomCode);
                console.log(
                    `🚪 Le salon ${roomCode} a été supprimé après la déconnexion de l'hôte.`,
                );

                this.io.to(roomCode).emit(ClientEvents.roomClosed, {
                    message: 'Room closed due to host disconnection',
                });
            }, 30000);

            return true;
        }

        return false;
    }

    private playerGraceTime(player: Player, socket: Socket, roomCode: string, room: Room): void {
        player.isConnected = false;
        console.log(
            `⏳ Joueur ${player.name} (${socket.id}) est déconnecté. Attente de reconnexion...`,
        );
        this.io.to(room.roomSocketId).emit(ClientEvents.disconnectedUser, {
            playerId: player.playerId,
        });
        this.emitPlayers(room);

        player.disconnectTimer = setTimeout(() => {
            if (player.isConnected) {
                console.log(`✅ Joueur ${player.name} (${socket.id}) s'est reconnecté à temps.`);
                return;
            }

            room.removePlayer(socket.id);
            console.log(`👋 Joueur ${socket.id} a quitté le salon ${roomCode}`);

            const newHost = room.migrateHost();
            if (newHost) {
                const newHostSocket = this.io.sockets.sockets.get(newHost.socketId);
                if (newHostSocket) {
                    newHostSocket.data.isHost = true;
                    newHostSocket.emit(ClientEvents.promoteToHost, {
                        message: 'You are now the host',
                    });
                }
                console.log(
                    `🔄 Le joueur ${newHost.name} (${newHost.socketId}) est maintenant l'hôte du salon ${roomCode}.`,
                );
            }

            this.emitPlayers(room);
        }, 30000);
    }

    private handleDisconnect(socket: Socket): void {
        socket.on('disconnect', () => {
            console.log(`🔴 Déconnexion : ${socket.id}`);

            const roomCode = socket.data.roomCode;
            if (!roomCode) return;

            const room = this.roomManager.getRoom(roomCode);
            if (!room) return;

            if (this.consoleGraceTime(room, roomCode, socket.id)) {
                return;
            }

            const player = room.players.find((p) => p.socketId === socket.id);
            if (!player) return;

            this.playerGraceTime(player, socket, roomCode, room);
        });
    }
}
