import eventsCodes from 'common';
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
export type { ErrorCode } from 'common';
export { ACCESSIBILITY_FEATURES, CONTROLLER_COMPONENTS, DIRECTIONS } from 'common/gameManifest';
export type {
    AccessibilityFeature,
    ControllerComponent,
    Direction,
    GameEntry,
    GameInfo,
    GameManifest,
} from 'common/gameManifest';

// Controller layout
export {
    LAYOUT_COMPONENT_TYPES,
    LAYOUT_LIMITS,
    parseControllerLayout,
    checkControllerAction,
    isControllerComponentType,
} from 'common/controllerLayout';
export type {
    SensorValues,
    ButtonSpec,
    ChoiceSpec,
    ControllerActionMap,
    ControllerComponentSpec,
    ControllerComponentType,
    ControllerLayout,
    DpadSpec,
    JoystickSpec,
    MotionSpec,
    TextSpec,
    TouchSpec,
} from 'common/controllerLayout';

export { GAME_STOP_REASONS, isGameStopReason } from 'common';
export type { GameStopReason } from 'common';

// Bridge protocol, for the platform page that hosts a game iframe
export {
    BRIDGE_SOURCE,
    BRIDGE_VERSION,
    BridgeEvents,
    BridgeErrorCodes,
    parseBridgeMessage,
    parseBridgeError,
    isGameAllowedEvent,
} from 'common/bridge';
export type {
    BridgeMessage,
    BridgeSnapshot,
    BridgePlayer,
    BridgeErrorPayload,
} from 'common/bridge';
const { ClientEvents, ServerEvents } = eventsCodes;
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
