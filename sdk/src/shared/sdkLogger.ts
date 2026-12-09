export interface SdkLogger {
    log(message: string): void;
    warn(message: string): void;
}

/** Logs to the browser console with a `[PanicControl]` prefix, only when `debug` is on. */
export function createSdkLogger(debug: boolean): SdkLogger {
    return {
        log(message: string): void {
            if (debug) {
                console.log(`[PanicControl] ${message}`);
            }
        },
        warn(message: string): void {
            if (debug) {
                console.warn(`[PanicControl] ${message}`);
            }
        },
    };
}
