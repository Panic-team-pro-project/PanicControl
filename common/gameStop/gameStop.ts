export const gameStopReasons = ['stopped', 'crashed', 'timeout'] as const;

export type GameStopReason = (typeof gameStopReasons)[number];

export function isGameStopReason(value: unknown): value is GameStopReason {
    return gameStopReasons.some((reason) => reason === value);
}
