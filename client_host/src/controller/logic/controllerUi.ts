import { PanicControlError } from 'sdk';
import type { CatalogueFocus, Direction, GameManifest } from 'sdk';

export const playerAlreadyConnected = 'This player is already connected.';
export const accountAlreadyInRoom = 'This account is already in the room.';
export const playerLinkedToOtherAccount = 'This player is linked to another account.';

const joinRefusals: Record<string, string> = {
    [playerAlreadyConnected]: 'Ta place est encore active. Réessaie dans quelques secondes.',
    [accountAlreadyInRoom]: 'Ton compte est déjà dans ce salon sur un autre appareil.',
    [playerLinkedToOtherAccount]: 'Cette place appartient à un autre compte.',
};

export function joinRefusalMessage(err: unknown): string | null {
    if (!(err instanceof Error)) {
        return null;
    }

    return joinRefusals[err.message] ?? null;
}

export const dpadButtons: { direction: Direction; label: string; glyph: string }[] = [
    { direction: 'up', label: 'Haut', glyph: '▲' },
    { direction: 'left', label: 'Gauche', glyph: '◀' },
    { direction: 'right', label: 'Droite', glyph: '▶' },
    { direction: 'down', label: 'Bas', glyph: '▼' },
];

const okLabels: Record<CatalogueFocus, string> = {
    game: 'OK — Lancer le jeu',
    achievements: 'OK — Afficher les succès',
    favorite: 'OK — Ajouter ou retirer des favoris',
    leaderboard: 'OK — Voir le classement',
};

// Label of the host's OK button: it acts on the element focused in the selected card.
export function okButtonLabel(focus: CatalogueFocus, pending: boolean): string {
    if (pending) {
        return 'Lancement…';
    }

    return okLabels[focus];
}

function playerNoun(n: number): string {
    return n > 1 ? 'joueurs' : 'joueur';
}

export function actionErrorMessage(err: unknown, selectedGame: GameManifest | null): string {
    if (err instanceof PanicControlError) {
        switch (err.code) {
            case 'NOT_ENOUGH_PLAYERS':
                if (!selectedGame) return 'Il faut plus de joueurs pour ce jeu.';
                return `Il faut au moins ${selectedGame.minPlayers} ${playerNoun(selectedGame.minPlayers)} pour ce jeu.`;
            case 'TOO_MANY_PLAYERS':
                if (!selectedGame) return 'Il y a trop de joueurs pour ce jeu.';
                return `Ce jeu accepte ${selectedGame.maxPlayers} ${playerNoun(selectedGame.maxPlayers)} au maximum.`;
            case 'NO_GAME_SELECTED':
                return 'Aucun jeu sélectionné.';
            case 'NOT_HOST':
                return "Seul l'hôte peut lancer ou quitter une partie.";
            case 'GAME_ALREADY_RUNNING':
                return 'Une partie est déjà en cours.';
            case 'NO_GAME_RUNNING':
                return 'Aucune partie en cours.';
            case 'TIMEOUT':
                return 'Le serveur ne répond pas. Réessaie dans un instant.';
        }
    }
    return 'Une erreur est survenue. Réessaie.';
}
