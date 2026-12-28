import type { Socket } from 'socket.io';
import { ClientEvents, ServerEvents } from 'common/events';
import { validatePlayerName } from '../../moderation/pseudoFilter.js';
import { generatePlayerId } from '../../rooms/ids.js';
import { Player } from '../../rooms/player.js';
import type { Room } from '../../rooms/room.js';
import type { SocketAccount } from '../realtime.types.js';
import type { RealtimeManager } from '../realtimeManager.js';

function refuse(socket: Socket, message: string): undefined {
    socket.emit(ClientEvents.error, { message });

    return undefined;
}

function reconnectPlayer(
    socket: Socket,
    player: Player,
    typedName: string,
    account: SocketAccount | undefined,
): Player | undefined {
    if (player.isConnected) {
        console.log(`❌ Reconnexion refusée, joueur déjà connecté : ${player.playerId}`);
        return refuse(socket, 'This player is already connected.');
    }
    if (player.account && account && player.account.userId !== account.userId) {
        console.log(`❌ Reconnexion refusée, joueur lié à un autre compte : ${player.playerId}`);
        return refuse(socket, 'This player is linked to another account.');
    }
    if (!player.account && account && !validatePlayerName(typedName)) {
        console.log(`❌ Nom de joueur invalide : ${typedName}`);
        return refuse(socket, 'Invalid player name');
    }

    console.log(`🔄 Joueur ${player.name} (${socket.id}) s'est reconnecté avec succès.`);
    player.socketId = socket.id;
    player.isConnected = true;
    if (!player.account) {
        player.name = typedName;
    }
    player.resetDisconnectTimer();

    return player;
}

function addPlayer(
    socket: Socket,
    room: Room,
    playerId: string,
    typedName: string,
    account: SocketAccount | undefined,
): Player | undefined {
    const name = account?.nickname ?? typedName;
    const isHost = room.players.length === 0;
    if (isHost) {
        console.log(
            `⚠️ Le salon ${room.roomCode} est vide. Le joueur ${name} (${socket.id}) devient l'hôte.`,
        );
    }

    const player = new Player(socket.id, playerId, name, isHost);
    if (account) {
        player.account = { userId: account.userId, avatar: account.avatar };
    }
    if (!room.addPlayer(player)) {
        console.log(`⚠️ Salon complet : ${room.roomCode}`);
        return refuse(socket, 'Room is full');
    }

    return player;
}

function seatPlayer(
    socket: Socket,
    room: Room,
    typedName: string,
    playerId: string | undefined,
): Player | undefined {
    const account = socket.data.account as SocketAccount | undefined;
    const id = playerId || generatePlayerId();
    console.log(
        `🔑 Tentative de connexion du joueur ${account?.nickname ?? typedName} (${socket.id}) au salon ${room.roomCode} newPlayerId: ${id}`,
    );
    const known = room.findPlayer(id);
    if (known) {
        return reconnectPlayer(socket, known, typedName, account);
    }

    const linked = account ? room.findPlayerByAccount(account.userId) : undefined;
    if (linked?.isConnected) {
        console.log(`❌ Compte déjà présent dans le salon ${room.roomCode}`);
        return refuse(socket, 'This account is already in the room.');
    }

    return linked
        ? reconnectPlayer(socket, linked, typedName, account)
        : addPlayer(socket, room, id, typedName, account);
}

function joinRoom(
    realtime: RealtimeManager,
    socket: Socket,
    roomCode: unknown,
    playerName: unknown,
    playerId: unknown,
): void {
    if (
        typeof roomCode !== 'string' ||
        typeof playerName !== 'string' ||
        (playerId !== undefined && typeof playerId !== 'string')
    ) {
        refuse(socket, 'Invalid payload');
        return;
    }

    const room = realtime.rooms.getRoom(roomCode);
    if (!room) {
        console.log(`❌ Salon introuvable : ${roomCode}`);
        refuse(socket, 'Room not found');
        return;
    }
    if (!socket.data.account && !validatePlayerName(playerName)) {
        console.log(`❌ Nom de joueur invalide : ${playerName}`);
        refuse(socket, 'Invalid player name');
        return;
    }

    const player = seatPlayer(socket, room, playerName, playerId);
    if (!player) {
        return;
    }

    socket.join(roomCode);
    socket.data.roomCode = roomCode;

    console.log(`📱 Joueur ${player.name} (${socket.id}) a rejoint ${roomCode}`);
    socket.emit(ClientEvents.playerJoined, { playerId: player.playerId, isHost: player.isHost });
    realtime.emitPlayerView(socket, room, player);
    realtime.emitPlayers(room);
}

export function registerJoinHandlers(socket: Socket, realtime: RealtimeManager): void {
    socket.on(ServerEvents.joinRoom, (roomCode: unknown, playerName: unknown, playerId?: unknown) =>
        joinRoom(realtime, socket, roomCode, playerName, playerId),
    );
}
