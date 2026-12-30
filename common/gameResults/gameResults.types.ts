export interface GameResult {
    playerId: string;
    won: boolean;
    score?: number;
}

export interface EndGamePayload {
    results: GameResult[];
}
