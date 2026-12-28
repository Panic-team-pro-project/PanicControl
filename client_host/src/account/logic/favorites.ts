export interface FavoriteGameItem {
    id: string;
    name: string;
    available: boolean;
}

// Favourites in the order they were added; a removed game keeps its id as name.
export function listFavoriteGames(
    games: { id: string; name: string }[] | null,
    favoriteIds: string[],
): FavoriteGameItem[] {
    const names = new Map((games ?? []).map((game) => [game.id, game.name]));

    return favoriteIds.map((id) => {
        const name = names.get(id);

        return { id, name: name ?? id, available: name !== undefined };
    });
}

export function favoriteToggleLabel(gameName: string, favorite: boolean): string {
    return favorite ? `Retirer ${gameName} des favoris` : `Ajouter ${gameName} aux favoris`;
}

export function favoriteToggleMessage(gameName: string, favorite: boolean): string {
    return favorite ? `${gameName} ajouté aux favoris` : `${gameName} retiré des favoris`;
}
