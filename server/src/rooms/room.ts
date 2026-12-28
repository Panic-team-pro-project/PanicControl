import { catalogueFocusOptions, moveCatalogueFocus, type CatalogueFocus } from 'common/catalogue';
import type { ControllerLayout, Direction } from 'common/controllerLayout';
import type { GameInfo } from 'common/gameManifest';
import { maxPlayersPerRoom } from '../config.js';
import type { Player } from './player.js';
import type { PlayerInfo } from 'common/players';
import type { RoomPhase } from './room.types.js';

export class Room {
    roomCode: string;
    roomSocketId: string;
    players: Player[];
    lastActionTimestamp: number;
    isConnected: boolean = true;
    disconnectTimer?: NodeJS.Timeout | undefined;
    readonly maxPlayers: number;
    phase: RoomPhase = 'lobby';
    selectedGameId: string | null = null;
    catalogueFocus: CatalogueFocus = 'game';
    consoleSignedIn = false;
    game: GameInfo | null = null;
    controllerLayout: ControllerLayout | null = null;

    constructor(roomCode: string, roomSocketId: string, maxPlayers: number = maxPlayersPerRoom) {
        this.roomCode = roomCode;
        this.roomSocketId = roomSocketId;
        this.players = [];
        this.lastActionTimestamp = Date.now();
        this.maxPlayers = maxPlayers;
    }

    resetDisconnectTimer(): void {
        if (this.disconnectTimer) {
            clearTimeout(this.disconnectTimer);
            this.disconnectTimer = undefined;
        }
    }

    updateLastActionTimestamp(): void {
        this.lastActionTimestamp = Date.now();
    }

    addPlayer(player: Player): boolean {
        if (this.players.length >= this.maxPlayers) {
            return false;
        }
        this.players.push(player);
        this.updateLastActionTimestamp();

        return true;
    }

    removePlayer(socketId: string): void {
        this.players = this.players.filter((player) => player.socketId !== socketId);
        this.updateLastActionTimestamp();
    }

    getPlayersInfos(): PlayerInfo[] {
        return this.players.map((player) => ({
            name: player.name,
            playerId: player.playerId,
            isConnected: player.isConnected,
            isHost: player.isHost,
            role: player.role,
            status: player.status,
            avatar: player.account?.avatar ?? null,
        }));
    }

    findPlayer(playerId: string): Player | undefined {
        return this.players.find((player) => player.playerId === playerId);
    }

    findPlayerByAccount(userId: string): Player | undefined {
        return this.players.find((player) => player.account?.userId === userId);
    }

    moveSelection(direction: Direction, gameIds: string[]): boolean {
        const first = gameIds[0];
        if (first === undefined) {
            return false;
        }

        const current = this.selectedGameId === null ? -1 : gameIds.indexOf(this.selectedGameId);
        if (current === -1) {
            this.selectedGameId = first;
            return true;
        }

        const step = direction === 'up' || direction === 'left' ? -1 : 1;
        const next = gameIds[Math.min(Math.max(current + step, 0), gameIds.length - 1)];
        if (next === undefined || next === this.selectedGameId) {
            return false;
        }

        this.selectedGameId = next;
        this.catalogueFocus = 'game';

        return true;
    }

    /** Moves the focus inside the selected card; `false` when it stays where it was. */
    moveFocus(step: -1 | 1, game: GameInfo | null): boolean {
        const options = catalogueFocusOptions(game, this.consoleSignedIn);
        const next = moveCatalogueFocus(options, this.catalogueFocus, step);
        if (next === this.catalogueFocus) {
            return false;
        }
        this.catalogueFocus = next;

        return true;
    }

    /** Records whether the console is signed in; `true` when the focus had to move back. */
    setConsoleSignedIn(signedIn: boolean, game: GameInfo | null): boolean {
        this.consoleSignedIn = signedIn;
        if (catalogueFocusOptions(game, signedIn).includes(this.catalogueFocus)) {
            return false;
        }
        this.catalogueFocus = 'game';

        return true;
    }

    startGame(manifest: GameInfo): void {
        this.phase = 'playing';
        this.game = manifest;
        this.controllerLayout = null;
        this.players.forEach((player) => player.resetGameState());
        this.updateLastActionTimestamp();
    }

    stopGame(): void {
        this.phase = 'lobby';
        this.catalogueFocus = 'game';
        this.game = null;
        this.controllerLayout = null;
        this.players.forEach((player) => player.resetGameState());
        this.updateLastActionTimestamp();
    }

    layoutFor(player: Player): ControllerLayout | null {
        return player.controllerLayout ?? this.controllerLayout;
    }

    setGlobalControllerLayout(layout: ControllerLayout): void {
        this.controllerLayout = layout;
        this.players.forEach((player) => {
            player.controllerLayout = null;
        });
    }

    migrateHost(): Player | undefined {
        const newHost = this.players[0];
        if (!newHost) {
            console.log(`⚠️ Aucun joueur restant pour devenir l'hôte du salon ${this.roomCode}.`);
            return undefined;
        }
        newHost.isHost = true;

        return newHost;
    }
}
