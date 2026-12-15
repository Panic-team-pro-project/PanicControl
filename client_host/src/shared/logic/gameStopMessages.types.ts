import type { GameStopReason } from 'sdk';

export interface ControllerAnnouncementState {
    runningGameName: string | null;
    stopReason: GameStopReason | null;
    selectedGameName: string | null;
}
