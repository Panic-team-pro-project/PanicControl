/** The part of `window` the channel needs: a parent to post to and `message` events. */
export interface BridgeWindow {
    parent: { postMessage(message: unknown, targetOrigin: string): void };
    addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
    addEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
    addEventListener(
        type: 'unhandledrejection',
        listener: (event: PromiseRejectionEvent) => void,
    ): void;
    removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
    removeEventListener(type: 'error', listener: (event: ErrorEvent) => void): void;
    removeEventListener(
        type: 'unhandledrejection',
        listener: (event: PromiseRejectionEvent) => void,
    ): void;
}

/** Options of `PostMessageChannel`. */
export interface PostMessageChannelOptions {
    /** Window of the game. Defaults to the global `window`. */
    window?: BridgeWindow;
    /** Target origin of the messages posted to the platform. Defaults to `'*'`. */
    parentOrigin?: string;
    /** Time to wait for the answer of a request, in milliseconds. Defaults to 5000. */
    requestTimeoutMs?: number;
}
