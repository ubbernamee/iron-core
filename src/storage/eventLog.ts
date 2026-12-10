/**
 * IRON CORE Append-Only Atomic Event Log (CRDT-ready local telemetry + Multi-Step Undo)
 *
 * Records discrete user actions with monotonic sequence numbers, device IDs, and typed
 * inverse payloads so any set completion or meal edit can be undone in 1 tap via Dynamic Island,
 * while computing exact real-world rest intervals between sets.
 */

export type IronCoreEventType =
  | 'SET_TOGGLED'
  | 'MEAL_ADDED'
  | 'MEAL_REMOVED'
  | 'WATER_CHANGED';

export interface SetToggledPayload {
  keys: string[];
  nextDone: boolean;
  prevStates: Record<string, boolean>;
  weightKg?: number | null;
  exerciseName?: string;
}

export interface MealLogPayload {
  uid: number;
  name: string;
  kcal: number;
  entrySnapshot?: unknown;
}

export interface WaterChangedPayload {
  prevMl: number;
  nextMl: number;
}

export interface IronCoreEvent<T = unknown> {
  id: string;
  seq: number;
  deviceId: string;
  ts: number;
  type: IronCoreEventType;
  label: string;
  payload: T;
  undone?: boolean;
}

const LOG_STORAGE_KEY = 'ironcore_event_log_v1';
const DEVICE_ID_KEY = 'ironcore_device_id_v1';
const MAX_LOG_EVENTS = 250;

function getOrCreateDeviceId(): string {
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(DEVICE_ID_KEY);
      if (existing && existing.length >= 6) return existing;
      const fresh = `dev-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_ID_KEY, fresh);
      return fresh;
    }
  } catch {}
  return 'dev-local';
}

function readLog(): IronCoreEvent[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LOG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as IronCoreEvent[]) : [];
    }
  } catch {}
  return [];
}

function writeLog(events: IronCoreEvent[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(events.slice(-MAX_LOG_EVENTS)));
    }
  } catch {}
}

let memoryLog: IronCoreEvent[] | null = null;

function ensureLog(): IronCoreEvent[] {
  if (!memoryLog) {
    memoryLog = readLog();
  }
  return memoryLog;
}

export function appendActionEvent<T>(
  type: IronCoreEventType,
  label: string,
  payload: T
): IronCoreEvent<T> {
  const list = ensureLog();
  const prevSeq = list.length > 0 ? list[list.length - 1].seq : 0;
  const ev: IronCoreEvent<T> = {
    id: `ev-${Date.now().toString(36)}-${(prevSeq + 1).toString(36)}`,
    seq: prevSeq + 1,
    deviceId: getOrCreateDeviceId(),
    ts: Date.now(),
    type,
    label,
    payload,
    undone: false,
  };
  list.push(ev);
  if (list.length > MAX_LOG_EVENTS) {
    list.splice(0, list.length - MAX_LOG_EVENTS);
  }
  writeLog(list);
  return ev;
}

export function popLatestUndoableEvent(): IronCoreEvent | null {
  const list = ensureLog();
  for (let i = list.length - 1; i >= 0; i--) {
    if (!list[i].undone) {
      list[i].undone = true;
      writeLog(list);
      return list[i];
    }
  }
  return null;
}

export function getRecentEventLog(limit = 40): IronCoreEvent[] {
  const list = ensureLog();
  return list.slice(-limit).reverse();
}

/**
 * Computes average real rest interval (in seconds) between consecutive completed sets today.
 */
export function computeRealRestTelemetrySec(eventsInput?: IronCoreEvent[]): {
  avgRestSec: number | null;
  samples: number;
} {
  const list = eventsInput || ensureLog();
  const cutoff = Date.now() - 1000 * 60 * 60 * 6; // last 6 hours
  const doneTimestamps = list
    .filter((e) => {
      if (e.undone || e.type !== 'SET_TOGGLED' || e.ts < cutoff) return false;
      const p = e.payload as Partial<SetToggledPayload>;
      return Boolean(p?.nextDone);
    })
    .map((e) => e.ts)
    .sort((a, b) => a - b);

  const intervals: number[] = [];
  for (let i = 1; i < doneTimestamps.length; i++) {
    const deltaSec = Math.round((doneTimestamps[i] - doneTimestamps[i - 1]) / 1000);
    if (deltaSec >= 20 && deltaSec <= 900) {
      intervals.push(deltaSec);
    }
  }
  if (intervals.length === 0) return { avgRestSec: null, samples: 0 };
  const sum = intervals.reduce((a, b) => a + b, 0);
  return { avgRestSec: Math.round(sum / intervals.length), samples: intervals.length };
}

/**
 * Deterministic CRDT-style event merge (deduplicates by id and orders by timestamp + seq).
 */
export function mergeEventLogs(local: IronCoreEvent[], remote: IronCoreEvent[]): IronCoreEvent[] {
  const byId = new Map<string, IronCoreEvent>();
  for (const e of [...local, ...remote]) {
    const prev = byId.get(e.id);
    if (!prev || (e.undone && !prev.undone)) {
      byId.set(e.id, e);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => a.ts - b.ts || a.seq - b.seq)
    .slice(-MAX_LOG_EVENTS);
}

export function _resetEventLogForTests(): void {
  memoryLog = [];
}
