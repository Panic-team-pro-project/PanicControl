import { useEffect, useRef, useState } from 'react';
import type { ConsoleDevSource } from '../devToolsContext';
import { EMPTY_STATS, SERVER_KEY, addLoss, addSample, prune } from './latencyStats';
import type { LatencyStats } from './latencyStats';

const INTERVAL_MS = 1000;
const TIMEOUT_MS = 2000;

const MAX_PLAYERS_PER_TICK = 18;

export type LatencyState = Readonly<Record<string, LatencyStats>>;

const NO_STATS: LatencyState = {};

export function useLatencyMonitor(
    source: ConsoleDevSource | null,
    connectedPlayerIds: readonly string[],
    active: boolean,
): LatencyState {
    const [stats, setStats] = useState<LatencyState>(NO_STATS);
    const idsRef = useRef<readonly string[]>(connectedPlayerIds);

    useEffect(() => {
        idsRef.current = connectedPlayerIds;
    }, [connectedPlayerIds]);

    useEffect(() => {
        if (!active || !source) {
            return;
        }

        const inFlight = new Set<string>();
        let cancelled = false;
        let cursor = 0;

        function measure(key: string, run: () => Promise<number>) {
            if (inFlight.has(key)) {
                return;
            }

            inFlight.add(key);
            run()
                .then(
                    (rtt: number | null) => rtt,
                    () => null,
                )
                .then((rtt) => {
                    inFlight.delete(key);
                    if (cancelled) {
                        return;
                    }

                    setStats((current) => {
                        const kept = prune(current, idsRef.current);
                        const previous = kept[key] ?? EMPTY_STATS;
                        return {
                            ...kept,
                            [key]: rtt === null ? addLoss(previous) : addSample(previous, rtt),
                        };
                    });
                });
        }

        function tick() {
            if (!source) {
                return;
            }

            const ids = idsRef.current;
            measure(SERVER_KEY, () => source.measureServerLatency(TIMEOUT_MS));
            const count = Math.min(ids.length, MAX_PLAYERS_PER_TICK);
            const start = ids.length > 0 ? cursor % ids.length : 0;

            for (let i = 0; i < count; i++) {
                const id = ids[(start + i) % ids.length];
                if (id !== undefined) {
                    measure(id, () => source.measureLatency(id, TIMEOUT_MS));
                }
            }
            cursor += count;
        }

        tick();
        const timer = setInterval(tick, INTERVAL_MS);
        return () => {
            cancelled = true;
            clearInterval(timer);
            setStats(NO_STATS);
        };
    }, [source, active]);

    return stats;
}
