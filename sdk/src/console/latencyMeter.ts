import { ClientEvents, ServerEvents } from 'common/events';
import type { Channel } from '../channels/channel.js';
import { PanicControlError } from '../errors.js';

interface PendingPing {
    playerId: string;
    startedAt: number;
    resolve: (ms: number) => void;
}

/** Latency measures of the console (developer mode): ping a player or the server. */
export class LatencyMeter {
    private nextPingId = 0;
    private readonly pendingPings = new Map<number, PendingPing>();
    private readonly cancels = new Set<(error: PanicControlError) => void>();
    private disconnected = false;

    constructor(private readonly channel: Channel) {
        this.channel.on(
            ClientEvents.latencyPong,
            (data: { playerId?: unknown; pingId?: unknown }) => {
                if (typeof data?.pingId !== 'number') {
                    return;
                }

                const pending = this.pendingPings.get(data.pingId);
                if (!pending || pending.playerId !== data.playerId) {
                    return;
                }

                this.pendingPings.delete(data.pingId);
                pending.resolve(performance.now() - pending.startedAt);
            },
        );
    }

    async measurePlayer(playerId: string, timeoutMs: number): Promise<number> {
        this.assertConnected();
        const pingId = this.nextPingId++;
        const startedAt = performance.now();
        let timer: ReturnType<typeof setTimeout> | undefined;
        const pong = new Promise<number>((resolve, reject) => {
            this.pendingPings.set(pingId, { playerId, startedAt, resolve });
            timer = setTimeout(() => {
                reject(new PanicControlError('TIMEOUT', `No answer from player ${playerId}`));
            }, timeoutMs);
        });
        pong.catch(() => {});

        try {
            return await this.cancellable(
                this.channel
                    .request(ServerEvents.pingPlayer, { playerId, pingId }, timeoutMs)
                    .then(() => pong),
            );
        } finally {
            clearTimeout(timer);
            this.pendingPings.delete(pingId);
        }
    }

    async measureServer(timeoutMs: number): Promise<number> {
        this.assertConnected();
        const startedAt = performance.now();
        await this.cancellable(this.channel.request(ServerEvents.pingServer, {}, timeoutMs));

        return performance.now() - startedAt;
    }

    /** Rejects the measures in progress, and the ones started later, with `DISCONNECTED`. */
    cancelAll(): void {
        this.disconnected = true;
        const error = new PanicControlError('DISCONNECTED', 'The SDK was disconnected');
        for (const cancel of [...this.cancels]) {
            cancel(error);
        }
        this.cancels.clear();
    }

    private assertConnected(): void {
        if (this.disconnected) {
            throw new PanicControlError('DISCONNECTED', 'The SDK was disconnected');
        }
    }

    private cancellable<T>(work: Promise<T>): Promise<T> {
        let cancel: (error: PanicControlError) => void = () => {};
        const cancelled = new Promise<never>((_, reject) => {
            cancel = reject;
        });
        this.cancels.add(cancel);

        return Promise.race([work, cancelled]).finally(() => this.cancels.delete(cancel));
    }
}
