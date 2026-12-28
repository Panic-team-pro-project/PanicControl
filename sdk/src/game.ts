/**
 * Entry of the game bundle `dist/panic-control-sdk.js`: the single file a game's screen page loads
 * in its PanicControl iframe. `ConsoleSDK` only, no Socket.IO (the platform uses `index.ts`).
 */
import { ConsoleSDKCore } from './console/consoleSDKCore.js';
import type { ConsoleSDKOptions } from './console/console.types.js';
import type { MessageMap } from './shared/shared.types.js';

export type { Channel } from './channels/channel.js';
export { PanicControlError } from './errors.js';
export type { SdkErrorCode } from './errors.js';
export type { ErrorCode } from 'common/events';
export {
    type AccessibilityFeature,
    accessibilityFeatures,
    type ControllerComponent,
    controllerComponents,
    type GameEntry,
    type GameInfo,
    type GameManifest,
} from 'common/gameManifest';
export { type Direction, directions } from 'common/controllerLayout';
export type { EndGamePayload, GameResult } from 'common/gameResults';
export type { PlayerListInfo } from './console/console.types.js';
export type { ConsoleSDKOptions };
export type { CatalogueState, MessageMap } from './shared/shared.types.js';
export type { MessageMeta } from './controller/controller.types.js';
export type { TrafficDirection, TrafficEntry, TransportOptions } from './channels/channel.types.js';

/**
 * Screen side of a game: creates the room, sees the players, receives their actions and talks
 * back to their phones. Meant for a game loaded in a PanicControl iframe: `serverUrl` is not supported here.
 *
 * @typeParam A Actions the controllers send, as `{ eventName: dataType }` (`void` for no data).
 * @typeParam M Messages the screen sends to the controllers, same shape.
 */
export class ConsoleSDK<
    A extends object = MessageMap,
    M extends object = MessageMap,
> extends ConsoleSDKCore<A, M> {
    constructor(options: ConsoleSDKOptions = {}) {
        super(options, null);
    }
}
