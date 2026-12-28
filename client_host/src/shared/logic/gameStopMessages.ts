import type { GameStopReason } from 'sdk';
import type { ControllerAnnouncementState } from './gameStopMessages.types';

const stopMessages: Record<GameStopReason, string> = {
    stopped: 'Partie terminée, retour au catalogue.',
    crashed: 'Le jeu ne répond plus. Retour au catalogue.',
    timeout: "Le jeu n'a pas pu se charger. Retour au catalogue.",
};

export function gameStopMessage(reason: GameStopReason): string {
    return stopMessages[reason];
}

export function isGameFailure(reason: GameStopReason): boolean {
    return reason === 'crashed' || reason === 'timeout';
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
