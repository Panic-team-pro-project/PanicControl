import type { GameInfo } from 'common/gameManifest';

export class Catalogue {
    private readonly games: GameInfo[];

    constructor(
        games: GameInfo[],
        private readonly directories: ReadonlyMap<string, string> = new Map(),
    ) {
        this.games = [...games].sort((a, b) => a.name.localeCompare(b.name));
    }

    list(): GameInfo[] {
        return [...this.games];
    }

    get(id: string): GameInfo | undefined {
        return this.games.find((game) => game.id === id);
    }

    directory(id: string): string | undefined {
        return this.get(id) ? this.directories.get(id) : undefined;
    }
}
