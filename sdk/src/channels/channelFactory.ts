import type { Channel } from './channel.js';
import { PostMessageChannel } from './postMessageChannel.js';
import type { ConsoleSDKOptions } from '../console/console.types.js';

/** Creates the channel of a server URL (Socket.IO). Not available in the game bundle. */
export type SocketFactory = (serverUrl: string) => Channel;

/**
 * Picks the channel of `ConsoleSDK`: the given `channel`, else a channel opened by `socketFactory`
 * for `serverUrl`, else the postMessage bridge when running inside an iframe. `ControllerSDK`
 * never uses the bridge.
 */
export function selectChannel(
    options: ConsoleSDKOptions,
    socketFactory: SocketFactory | null,
): Channel {
    if (options.channel !== undefined) {
        return options.channel;
    }

    if (options.serverUrl !== undefined) {
        if (socketFactory === null) {
            throw new Error(
                `ConsoleSDK: serverUrl is not supported in the game bundle, load the game in a PanicControl iframe`,
            );
        }

        return socketFactory(options.serverUrl);
    }

    if (typeof window !== 'undefined' && window.parent !== undefined && window.parent !== window) {
        return new PostMessageChannel();
    }

    throw new Error('ConsoleSDK needs either serverUrl or channel');
}
