import { type BridgeErrorPayload, bridgeErrorMessageMax, bridgeErrorStackMax } from 'common/bridge';

const errorReportLimit = 10;
const errorReportWindowMs = 10_000;

/**
 * Turns the uncaught errors and unhandled promise rejections of a game page into `bridge:error`
 * reports, at most 10 per 10 seconds. The errors are not swallowed: they still show in devtools.
 */
export class GameErrorReporter {
    private reportTimes: number[] = [];

    constructor(private readonly send: (report: BridgeErrorPayload) => void) {}

    readonly onError = (event: ErrorEvent): void => {
        const stack: unknown = (event.error as { stack?: unknown } | null | undefined)?.stack;
        this.report(event.message, typeof stack === 'string' ? stack : undefined);
    };

    readonly onUnhandledRejection = (event: PromiseRejectionEvent): void => {
        const reason: unknown = event.reason;
        if (reason instanceof Error) {
            this.report(reason.message, reason.stack);
        } else {
            this.report(String(reason), undefined);
        }
    };

    private report(rawMessage: unknown, rawStack: string | undefined): void {
        try {
            const now = Date.now();
            this.reportTimes = this.reportTimes.filter((time) => now - time < errorReportWindowMs);
            if (this.reportTimes.length >= errorReportLimit) {
                return;
            }

            this.reportTimes.push(now);

            const text = typeof rawMessage === 'string' ? rawMessage : '';
            const report: BridgeErrorPayload = {
                message: (text === '' ? 'Unknown error' : text).slice(0, bridgeErrorMessageMax),
            };
            if (rawStack !== undefined && rawStack !== '') {
                report.stack = rawStack.slice(0, bridgeErrorStackMax);
            }

            this.send(report);
        } catch {
            // Reporting must never throw inside an error handler
        }
    }
}
