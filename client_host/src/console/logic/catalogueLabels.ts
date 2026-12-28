import type { AccessibilityFeature, GameManifest } from 'sdk';

export const featureLabels: Record<AccessibilityFeature, string> = {
    colorBlind: 'Mode daltonien',
    textSize: 'Taille du texte',
    slowDown: 'Ralentissement',
    textToSpeech: 'Lecture à voix haute',
    subtitles: 'Sous-titres',
    noFlashing: 'Sans effets clignotants',
    noVibration: 'Sans vibrations',
};

export function playersLabel(game: GameManifest): string {
    const unit = (n: number): string => (n > 1 ? 'joueurs' : 'joueur');
    if (game.minPlayers === game.maxPlayers) return `${game.minPlayers} ${unit(game.maxPlayers)}`;

    return `${game.minPlayers} à ${game.maxPlayers} joueurs`;
}
