import type { GameInfo } from 'common/gameManifest';

/** Loosest messages map: any event name, any data. Used when a game does not declare its own. */
export type MessageMap = Record<string, unknown>;

/** Names usable as event types in a messages map. */
export type EventKey<T> = Extract<keyof T, string>;

/**
 * Argument list for the data of an event declared in a map:
 * `void` or `undefined` means no argument, `unknown` means optional, anything else is required.
 */
export type DataArgs<T> = unknown extends T
    ? [data?: T]
    : [T] extends [void | undefined]
      ? []
      : [data: T];

/** The games the console can launch and the one currently highlighted. */
export interface CatalogueState {
    games: GameInfo[];
    selectedGameId: string | null;
}
