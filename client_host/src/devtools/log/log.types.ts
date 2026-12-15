import type { TrafficDirection, TrafficEntry } from 'sdk';

export interface LogEntry extends TrafficEntry {
    id: number;
    sourceId: string;
    source: string;
}

export interface LogFilter {
    sourceId: string;
    direction: TrafficDirection | '';
    event: string;
}

export interface ReceivedMessage {
    id: number;
    type: string;
    data: unknown;
    isPrivate: boolean;
}

export type RecordTraffic = (sourceId: string, source: string, entry: TrafficEntry) => void;

export interface LogPause {
    entries: LogEntry[];
    lastId: number;
}

export interface MessageLog {
    entries: LogEntry[];
    pause: LogPause | null;
    setPaused: (paused: boolean) => void;
    clear: () => void;
    record: RecordTraffic;
}

export interface LogSource {
    sourceId: string;
    source: string;
}
