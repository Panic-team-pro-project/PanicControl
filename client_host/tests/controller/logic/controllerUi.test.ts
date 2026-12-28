import { describe, expect, it } from 'vitest';
import { PanicControlError } from 'sdk';
import type { GameManifest } from 'sdk';
import {
    accountAlreadyInRoom,
    actionErrorMessage,
    dpadButtons,
    joinRefusalMessage,
    okButtonLabel,
    playerAlreadyConnected,
    playerLinkedToOtherAccount,
} from '../../../src/controller/logic/controllerUi';

const DUO: GameManifest = {
    id: 'duo',
    name: 'Duo',
    version: '1.0.0',
    minPlayers: 2,
    maxPlayers: 2,
    durationMinutes: 5,
    controllerComponents: ['button'],
    accessibilityFeatures: [],
    entry: { screen: 'screen.html' },
};

const SOLO: GameManifest = { ...DUO, id: 'solo', name: 'Solo', minPlayers: 1, maxPlayers: 1 };

function refused(code: ConstructorParameters<typeof PanicControlError>[0]) {
    return new PanicControlError(code, 'server message');
}

describe('actionErrorMessage', () => {
    it("explains the selected game's player count", () => {
        expect(actionErrorMessage(refused('NOT_ENOUGH_PLAYERS'), DUO)).toBe(
            'Il faut au moins 2 joueurs pour ce jeu.',
        );
        expect(actionErrorMessage(refused('TOO_MANY_PLAYERS'), DUO)).toBe(
            'Ce jeu accepte 2 joueurs au maximum.',
        );
    });

    it('uses the singular for one player', () => {
        expect(actionErrorMessage(refused('NOT_ENOUGH_PLAYERS'), SOLO)).toBe(
            'Il faut au moins 1 joueur pour ce jeu.',
        );
        expect(actionErrorMessage(refused('TOO_MANY_PLAYERS'), SOLO)).toBe(
            'Ce jeu accepte 1 joueur au maximum.',
        );
    });

    it('stays general when no game is selected', () => {
        expect(actionErrorMessage(refused('NOT_ENOUGH_PLAYERS'), null)).toBe(
            'Il faut plus de joueurs pour ce jeu.',
        );
        expect(actionErrorMessage(refused('TOO_MANY_PLAYERS'), null)).toBe(
            'Il y a trop de joueurs pour ce jeu.',
        );
    });

    it('translates the other refusals', () => {
        expect(actionErrorMessage(refused('NO_GAME_SELECTED'), null)).toBe(
            'Aucun jeu sélectionné.',
        );
        expect(actionErrorMessage(refused('NOT_HOST'), null)).toBe(
            "Seul l'hôte peut lancer ou quitter une partie.",
        );
        expect(actionErrorMessage(refused('GAME_ALREADY_RUNNING'), null)).toBe(
            'Une partie est déjà en cours.',
        );
        expect(actionErrorMessage(refused('NO_GAME_RUNNING'), null)).toBe(
            'Aucune partie en cours.',
        );
        expect(actionErrorMessage(refused('TIMEOUT'), null)).toBe(
            'Le serveur ne répond pas. Réessaie dans un instant.',
        );
    });

    it('falls back to a general message for anything else', () => {
        expect(actionErrorMessage(new Error('boom'), DUO)).toBe(
            'Une erreur est survenue. Réessaie.',
        );
        expect(actionErrorMessage(refused('BAD_RESPONSE'), DUO)).toBe(
            'Une erreur est survenue. Réessaie.',
        );
    });
});

describe('joinRefusalMessage', () => {
    it('translates the account and seat refusals', () => {
        expect(joinRefusalMessage(new Error(accountAlreadyInRoom))).toBe(
            'Ton compte est déjà dans ce salon sur un autre appareil.',
        );
        expect(joinRefusalMessage(new Error(playerLinkedToOtherAccount))).toBe(
            'Cette place appartient à un autre compte.',
        );
        expect(joinRefusalMessage(new Error(playerAlreadyConnected))).toBe(
            'Ta place est encore active. Réessaie dans quelques secondes.',
        );
    });

    it('returns null for anything else', () => {
        expect(joinRefusalMessage(new Error('boom'))).toBeNull();
        expect(joinRefusalMessage('boom')).toBeNull();
    });
});

describe('dpadButtons', () => {
    it('has the 4 directions, each with a French label', () => {
        expect(dpadButtons.map((button) => button.direction).sort()).toEqual([
            'down',
            'left',
            'right',
            'up',
        ]);
        expect(dpadButtons.every((button) => button.label.length > 0)).toBe(true);
    });
});

describe('okButtonLabel', () => {
    it('names what OK does on the focused element', () => {
        expect(okButtonLabel('game', false)).toBe('OK — Lancer le jeu');
        expect(okButtonLabel('leaderboard', false)).toBe('OK — Voir le classement');
        expect(okButtonLabel('favorite', false)).toBe('OK — Ajouter ou retirer des favoris');
        expect(okButtonLabel('game', true)).toBe('Lancement…');
    });
});
