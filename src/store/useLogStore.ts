import { create } from 'zustand';
import { PlaceResult } from '../types';

export type LogType = 'geocode' | 'nearby' | 'textsearch' | 'overpass';
export type LogStatus = 'ok' | 'error' | 'cache';

export interface LogEntry {
  id: string;
  ts: number;
  type: LogType;
  status: LogStatus;
  resultCount: number;
  durationMs: number;
  info: string;
  rawPlaces?: PlaceResult[];
  filteredPlaces?: PlaceResult[];
}

interface LogStore {
  entries: LogEntry[];
  addLog: (entry: Omit<LogEntry, 'id'>) => void;
  clear: () => void;
}

let _seq = 0;

export const useLogStore = create<LogStore>((set) => ({
  entries: [],
  addLog: (entry) =>
    set((s) => ({
      entries: [{ ...entry, id: String(++_seq) }, ...s.entries].slice(0, 200),
    })),
  clear: () => set({ entries: [] }),
}));
