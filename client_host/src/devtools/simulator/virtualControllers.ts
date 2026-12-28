import type { ControllerPhase, VirtualController } from './simulator.types';

export const phaseLabels: Record<ControllerPhase, string> = {
    joining: 'Connexion…',
    joined: 'En ligne',
    offline: 'Connexion coupée',
    failed: 'Refusée',
};

export function newController(id: number, name: string, roomCode: string): VirtualController {
    return {
        id,
        name,
        roomCode,
        playerId: null,
        phase: 'joining',
        connected: false,
        isHost: false,
        consoleOnline: true,
        error: '',
        sdk: null,
    };
}

export function nextBotName(names: string[]): string {
    const used = new Set(names);
    let number = 1;
    while (used.has(`Bot ${number}`)) number++;
    return `Bot ${number}`;
}

export function normalizeRoomCode(code: string): string {
    return code.trim().toUpperCase();
}

export function controllerSourceId(id: number): string {
    return `controller-${id}`;
}
