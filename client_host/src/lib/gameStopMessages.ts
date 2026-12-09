import type { GameStopReason } from 'sdk';

const MESSAGES: Record<GameStopReason, string> = {
    stopped: 'Partie terminée, retour au catalogue.',
    crashed: 'Le jeu ne répond plus. Retour au catalogue.',
    timeout: "Le jeu n'a pas pu se charger. Retour au catalogue.",
};

export function gameStopMessage(reason: GameStopReason): string {
    return MESSAGES[reason];
}

export function isGameFailure(reason: GameStopReason): boolean {
    return reason === 'crashed' || reason === 'timeout';
}

export interface ControllerAnnouncementState {
    runningGameName: string | null;
    stopReason: GameStopReason | null;
    selectedGameName: string | null;
}

export function controllerAnnouncement(state: ControllerAnnouncementState): string {
    if (state.runningGameName !== null) {
        return `Partie lancée : ${state.runningGameName}`;
    }
    if (state.stopReason !== null) {
        return gameStopMessage(state.stopReason);
    }
    if (state.selectedGameName !== null) {
        return `Jeu sélectionné : ${state.selectedGameName}`;
    }
    return '';
}
