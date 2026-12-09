import { ClientEvents, ServerEvents } from 'common/events';
import { io } from 'socket.io-client';
import { SocketChannel } from './socketChannel.js';
import type { SocketFactory } from './channelFactory.js';
import { ConsoleSDKCore } from './consoleSDK.js';
import type { ConsoleSDKOptions } from './Types/consoleTypes.js';
import type { ControllerSDKOptions } from './Types/controllerTypes.js';
import type { MessageMap } from './Types/sharedTypes.js';

export type { Channel } from './channel.js';
export { ControllerSDK } from './controllerSDK.js';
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

// Controller layout

export { type GameStopReason, gameStopReasons, isGameStopReason } from 'common/gameStop';

// Bridge protocol, for the platform page that hosts a game iframe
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
export { ClientEvents, ServerEvents };
export type { PlayerListInfo } from './Types/consoleTypes.js';
export type { ConsoleSDKOptions, ControllerSDKOptions };
export type {
    CatalogueState,
    MessageMap,
    MessageMeta,
    PlayerState,
    TrafficDirection,
    TrafficEntry,
    TransportOptions,
} from './Types/sharedTypes.js';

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
}
