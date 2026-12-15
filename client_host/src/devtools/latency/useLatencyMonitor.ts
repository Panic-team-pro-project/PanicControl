import { useEffect, useRef, useState } from 'react';
import type { ConsoleDevSource } from '../devTools.types';
import { emptyStats, serverKey, addLoss, addSample, prune } from './latencyStats';
import type { LatencyState } from './latency.types';

const latencyIntervalMs = 1000;
const latencyTimeoutMs = 2000;

const maxPlayersPerTick = 18;

const noStats: LatencyState = {};

export function useLatencyMonitor(
    source: ConsoleDevSource | null,
    connectedPlayerIds: readonly string[],
    active: boolean,
): LatencyState {
    const [stats, setStats] = useState<LatencyState>(noStats);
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
                        const previous = kept[key] ?? emptyStats;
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
            measure(serverKey, () => source.measureServerLatency(latencyTimeoutMs));
            const count = Math.min(ids.length, maxPlayersPerTick);
            const start = ids.length > 0 ? cursor % ids.length : 0;

            for (let i = 0; i < count; i++) {
                const id = ids[(start + i) % ids.length];
                if (id !== undefined) {
                    measure(id, () => source.measureLatency(id, latencyTimeoutMs));
                }
            }
            cursor += count;
        }

        tick();
        const timer = setInterval(tick, latencyIntervalMs);
        return () => {
            cancelled = true;
            clearInterval(timer);
            setStats(noStats);
        };
    }, [source, active]);

    return stats;
}
