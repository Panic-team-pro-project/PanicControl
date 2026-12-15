import { ClientEvents } from 'common/events';

/** Time to wait for the answer of a request, in milliseconds. */
export const defaultRequestTimeoutMs = 5000;

type Subscribe = <T extends unknown[]>(event: string, handler: (...args: T) => void) => () => void;

/**
 * `Channel.waitFor` of both channels: calls `send`, then resolves with the data of `successEvent`,
 * or rejects with the message of the platform's `error` event, or `timeoutMessage` after the delay.
 */
export function waitForEvent<T>(
    on: Subscribe,
    successEvent: string,
    send: () => void,
    timeoutMessage: string,
    timeoutMs: number = defaultRequestTimeoutMs,
): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const stop = (): void => {
            clearTimeout(timer);
            offSuccess();
            offError();
        };
        const timer = setTimeout(() => {
            stop();
            reject(new Error(timeoutMessage));
        }, timeoutMs);
        const offSuccess = on<[T]>(successEvent, (data) => {
            stop();
            resolve(data);
        });
        const offError = on<[{ message: string }]>(ClientEvents.error, (error) => {
            stop();
            reject(new Error(error.message));
        });

        send();
    });
}
