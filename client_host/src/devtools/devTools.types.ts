import type { ConsoleSDK, TrafficEntry } from 'sdk';
import type { LatencyState } from './latency/latency.types';
import type { VirtualControllers } from './simulator/simulator.types';

export type ConsoleDevSource = Pick<
    ConsoleSDK,
    'onTraffic' | 'onUpdatePlayers' | 'measureLatency' | 'measureServerLatency'
>;

export interface LatencyView {
    players: { playerId: string; name: string }[];
    stats: LatencyState;
}

export interface DevTools {
    /** Developer mode is on */
    enabled: boolean;
    setEnabled: (on: boolean) => void;
    open: boolean;
    setOpen: (open: boolean) => void;
    consoleRoom: string | null;
    setConsoleRoom: (roomCode: string | null) => void;
    simulator: VirtualControllers;
    latency: LatencyView;
    /**
     * Logs the messages of the console page's SDK while developer mode is on.
     * Returns the function to call when the page drops this SDK.
     */
    registerConsole: (sdk: ConsoleDevSource) => () => void;
    logGameTraffic: (entry: TrafficEntry) => void;
}

export interface ConsoleLink {
    consoleSdk: ConsoleDevSource | null;
    connectedPlayers: LatencyView['players'];
    registerConsole: DevTools['registerConsole'];
}
