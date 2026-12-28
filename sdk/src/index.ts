import { ClientEvents, ServerEvents } from 'common/events';
import { io } from 'socket.io-client';
import { SocketChannel } from './channels/socketChannel.js';
import type { SocketFactory } from './channels/channelFactory.js';
import { ConsoleSDKCore } from './console/consoleSDKCore.js';
import type { ConsoleSDKOptions } from './console/console.types.js';
import type { ControllerSDKOptions } from './controller/controller.types.js';
import type { MessageMap } from './shared/shared.types.js';
import type { CatalogueCommandEvent } from 'common/catalogue';

export type { Channel } from './channels/channel.js';
export { ControllerSDK } from './controller/controllerSDK.js';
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
export {
    type ButtonSpec,
    checkControllerAction,
    type ChoiceSpec,
    type ControllerActionMap,
    type ControllerComponentSpec,
    type ControllerComponentType,
    type ControllerLayout,
    type Direction,
    directions,
    type DpadSpec,
    isControllerComponentType,
    type JoystickSpec,
    layoutComponentTypes,
    layoutLimits,
    type MotionSpec,
    parseControllerLayout,
    type SensorValues,
    type TextSpec,
    type TouchSpec,
} from 'common/controllerLayout';

export { type GameStopReason, gameStopReasons, isGameStopReason } from 'common/gameStop';
export { type EndGamePayload, type GameResult, parseEndGamePayload } from 'common/gameResults';
export {
    type AchievementDefinition,
    type UnlockAchievementPayload,
    type UnlockedAchievement,
    parseUnlockAchievementPayload,
} from 'common/achievements';

export {
    BridgeErrorCodes,
    type BridgeErrorPayload,
    BridgeEvents,
    type BridgeMessage,
    type BridgePlayer,
    type BridgeSnapshot,
    bridgeSource,
    bridgeVersion,
    isGameAllowedEvent,
    parseBridgeError,
    parseBridgeMessage,
} from 'common/bridge';
// Payload checks, for the platform page that validates what a game sends over the bridge.
export { isNonEmptyString, isPlainObject, isStringOrNull } from 'common/validation';
export { ClientEvents, ServerEvents };
export type { PlayerListInfo } from './console/console.types.js';
export type { ConsoleSDKOptions, ControllerSDKOptions };
export type { CatalogueState, MessageMap } from './shared/shared.types.js';
export type { MessageMeta, PlayerState } from './controller/controller.types.js';
export type { TrafficDirection, TrafficEntry, TransportOptions } from './channels/channel.types.js';
export {
    type CatalogueCommand,
    type CatalogueCommandEvent,
    type CatalogueFocus,
    catalogueFocuses,
    catalogueFocusOptions,
} from 'common/catalogue';

const createSocketChannel: SocketFactory = (url) => new SocketChannel(io(url));

/**
 * Screen side of a game: creates the room, sees the players, receives their actions and talks
 * back to their phones. Without options, a game loaded in a PanicControl iframe uses the platform.
 *
 * @typeParam A Actions the controllers send, as `{ eventName: dataType }` (`void` for no data).
 * @typeParam M Messages the screen sends to the controllers, same shape.
 */
export class ConsoleSDK<
    A extends object = MessageMap,
    M extends object = MessageMap,
> extends ConsoleSDKCore<A, M> {
    constructor(options: ConsoleSDKOptions = {}) {
        super(options, createSocketChannel);
    }

    /**
     * Platform console only: tells the server whether this console is signed in to an account,
     * which makes the favourite and leaderboard buttons of the catalogue cards reachable from
     * the host's controller. Send it after creating or taking back the room, and on each change.
     */
    setAccountSignedIn(signedIn: boolean): void {
        this.channel.emit(ServerEvents.setConsoleAccount, { signedIn });
    }

    /**
     * Platform console only: called when the host presses OK or Back on the focused element of
     * the selected catalogue card. Returns the unsubscribe function.
     */
    onCatalogueCommand(callback: (event: CatalogueCommandEvent) => void): () => void {
        return this.channel.on(ClientEvents.catalogueCommand, callback);
    }
}
