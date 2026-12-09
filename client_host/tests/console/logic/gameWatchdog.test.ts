import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGameWatchdog } from '../../../src/console/logic/gameWatchdog';
import type { GameWatchdogOptions } from '../../../src/console/logic/gameWatchdog.types';

function setup(extra: Partial<GameWatchdogOptions> = {}) {
    const sendPing = vi.fn();
    const onFailure = vi.fn();
    const watchdog = createGameWatchdog({ sendPing, onFailure, ...extra });
    return { sendPing, onFailure, watchdog };
}

describe('game watchdog', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    describe('load timeout', () => {
        it('fails with timeout once if the game is not ready 15 s after the frame loaded', () => {
            const t = setup();
            t.watchdog.frameLoaded();
            vi.advanceTimersByTime(14_999);
            expect(t.onFailure).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            vi.advanceTimersByTime(60_000);
            expect(t.onFailure).toHaveBeenCalledTimes(1);
            expect(t.onFailure).toHaveBeenCalledWith('timeout');
        });

        it('keeps the first timer when frameLoaded is repeated', () => {
            const t = setup();
            t.watchdog.frameLoaded();
            vi.advanceTimersByTime(10_000);
            t.watchdog.frameLoaded();
            vi.advanceTimersByTime(5_000);
            expect(t.onFailure).toHaveBeenCalledWith('timeout');
        });

        it('does not fail when ready arrives in time', () => {
            const t = setup();
            t.watchdog.frameLoaded();
            vi.advanceTimersByTime(14_000);
            t.watchdog.ready();
            t.watchdog.pong();
            vi.advanceTimersByTime(2_000);
            expect(t.onFailure).not.toHaveBeenCalled();
        });

        it('starts no load timer when ready came before frameLoaded', () => {
            const t = setup();
            t.watchdog.ready();
            t.watchdog.frameLoaded();
            t.watchdog.pong();
            vi.advanceTimersByTime(15_000);
            expect(t.onFailure).not.toHaveBeenCalled();
        });

        it('does nothing without frameLoaded nor ready', () => {
            const t = setup();
            vi.advanceTimersByTime(120_000);
            expect(t.onFailure).not.toHaveBeenCalled();
            expect(t.sendPing).not.toHaveBeenCalled();
        });
    });

    describe('heartbeat', () => {
        it('pings every 5 s after ready', () => {
            const t = setup();
            t.watchdog.ready();
            vi.advanceTimersByTime(4_999);
            expect(t.sendPing).not.toHaveBeenCalled();
            vi.advanceTimersByTime(1);
            expect(t.sendPing).toHaveBeenCalledTimes(1);
            vi.advanceTimersByTime(5_000);
            expect(t.sendPing).toHaveBeenCalledTimes(2);
        });

        it('fails with crashed at the 4th tick without pongs, not earlier', () => {
            const t = setup();
            t.watchdog.ready();
            vi.advanceTimersByTime(15_000);
            expect(t.sendPing).toHaveBeenCalledTimes(3);
            expect(t.onFailure).not.toHaveBeenCalled();
            vi.advanceTimersByTime(5_000);
            expect(t.onFailure).toHaveBeenCalledTimes(1);
            expect(t.onFailure).toHaveBeenCalledWith('crashed');
            expect(t.sendPing).toHaveBeenCalledTimes(3);
        });

        it('stays healthy when every ping is answered', () => {
            const t = setup();
            t.sendPing.mockImplementation(() => t.watchdog.pong());
            t.watchdog.ready();
            vi.advanceTimersByTime(60_000);
            expect(t.onFailure).not.toHaveBeenCalled();
            expect(t.sendPing).toHaveBeenCalledTimes(12);
        });

        it('resets the missed count on pong', () => {
            const t = setup();
            t.watchdog.ready();
            vi.advanceTimersByTime(10_000);
            t.watchdog.pong();
            vi.advanceTimersByTime(10_000);
            expect(t.onFailure).not.toHaveBeenCalled();
        });

        it('keeps the heartbeat and resets the count on a second ready', () => {
            const t = setup();
            t.watchdog.ready();
            vi.advanceTimersByTime(10_000);
            t.watchdog.ready();
            vi.advanceTimersByTime(15_000);
            expect(t.onFailure).not.toHaveBeenCalled();
            vi.advanceTimersByTime(5_000);
            expect(t.onFailure).toHaveBeenCalledWith('crashed');
        });

        it('stops pinging and failing while paused', () => {
            const t = setup();
            t.watchdog.ready();
            vi.advanceTimersByTime(5_000);
            t.watchdog.pause();
            vi.advanceTimersByTime(120_000);
            expect(t.sendPing).toHaveBeenCalledTimes(1);
            expect(t.onFailure).not.toHaveBeenCalled();
        });

        it('restarts with a reset count on resume', () => {
            const t = setup();
            t.watchdog.ready();
            vi.advanceTimersByTime(15_000);
            t.watchdog.pause();
            t.watchdog.resume();
            vi.advanceTimersByTime(15_000);
            expect(t.onFailure).not.toHaveBeenCalled();
            vi.advanceTimersByTime(5_000);
            expect(t.onFailure).toHaveBeenCalledWith('crashed');
        });

        it('does not start a heartbeat on resume before ready', () => {
            const t = setup();
            t.watchdog.resume();
            vi.advanceTimersByTime(60_000);
            expect(t.sendPing).not.toHaveBeenCalled();
        });

        it('keeps the load timer running while paused', () => {
            const t = setup();
            t.watchdog.frameLoaded();
            t.watchdog.pause();
            vi.advanceTimersByTime(15_000);
            expect(t.onFailure).toHaveBeenCalledWith('timeout');
        });
    });

    describe('lifecycle', () => {
        it('reports a failure at most once and goes quiet afterwards', () => {
            const t = setup();
            t.watchdog.frameLoaded();
            vi.advanceTimersByTime(15_000);
            t.watchdog.ready();
            t.watchdog.resume();
            vi.advanceTimersByTime(60_000);
            expect(t.onFailure).toHaveBeenCalledTimes(1);
            expect(t.sendPing).not.toHaveBeenCalled();
        });

        it('clears everything on dispose', () => {
            const t = setup();
            t.watchdog.frameLoaded();
            t.watchdog.dispose();
            vi.advanceTimersByTime(60_000);
            expect(t.onFailure).not.toHaveBeenCalled();

            const u = setup();
            u.watchdog.ready();
            u.watchdog.dispose();
            u.watchdog.resume();
            vi.advanceTimersByTime(60_000);
            expect(u.sendPing).not.toHaveBeenCalled();
            expect(u.onFailure).not.toHaveBeenCalled();
        });

        it('respects custom options', () => {
            const t = setup({ loadTimeoutMs: 100, pingIntervalMs: 10, maxMissedPings: 1 });
            t.watchdog.frameLoaded();
            vi.advanceTimersByTime(100);
            expect(t.onFailure).toHaveBeenCalledWith('timeout');

            const u = setup({ pingIntervalMs: 10, maxMissedPings: 1 });
            u.watchdog.ready();
            vi.advanceTimersByTime(20);
            expect(u.sendPing).toHaveBeenCalledTimes(1);
            expect(u.onFailure).toHaveBeenCalledWith('crashed');
        });
    });
});
