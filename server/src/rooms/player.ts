import type { ControllerLayout } from 'common/controllerLayout';
import type { PlayerAccount } from './room.types.js';

export class Player {
    isConnected = true;
    disconnectTimer?: NodeJS.Timeout | undefined;
    role: string | null = null;
    status: string | null = null;
    controllerLayout: ControllerLayout | null = null;
    account: PlayerAccount | null = null;

    constructor(
        public socketId: string,
        readonly playerId: string,
        public name: string,
        public isHost = false,
    ) {}

    resetGameState(): void {
        this.role = null;
        this.status = null;
        this.controllerLayout = null;
    }

    resetDisconnectTimer(): void {
        if (this.disconnectTimer) {
            clearTimeout(this.disconnectTimer);
            this.disconnectTimer = undefined;
        }
    }
}
