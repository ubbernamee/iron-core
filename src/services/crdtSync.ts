/**
 * IRON CORE 8.0 — Conflict-Free CRDT Event-Log Synchronization
 *
 * Uses BroadcastChannel for instant multi-tab state convergence on desktop/iPad
 * and merges remote event streams deterministically via mergeEventLogs().
 */

import { getRecentEventLog, IronCoreEvent, mergeEventLogs } from '../storage/eventLog';
import { ui80Store } from '../stores/appExternalStores';

const CHANNEL_NAME = 'ironcore-crdt-events-v8';
const LOG_STORAGE_KEY = 'ironcore_event_log_v1';

let channel: BroadcastChannel | null = null;

export function broadcastCrdtEvents(events: IronCoreEvent[]): void {
  if (typeof BroadcastChannel === 'undefined' || events.length === 0) return;
  try {
    if (!channel) channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage({ type: 'crdt-merge', events: events.slice(-20) });
  } catch {}
}

export function initCrdtEventSync(onRemoteMerged?: (mergedCount: number) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') {
    return () => {};
  }
  try {
    if (!channel) {
      channel = new BroadcastChannel(CHANNEL_NAME);
    }
    const ch = channel;
    const onMessage = (ev: MessageEvent<{ type?: string; events?: IronCoreEvent[] }>) => {
      if (ev.data?.type !== 'crdt-merge' || !Array.isArray(ev.data.events)) return;
      const local = getRecentEventLog(250).reverse();
      const merged = mergeEventLogs(local, ev.data.events);
      try {
        localStorage.setItem(LOG_STORAGE_KEY, JSON.stringify(merged));
      } catch {}
      ui80Store.setState((s) => ({
        ...s,
        crdtSyncStatus: `CRDT синхронизирован (${merged.length} соб.)`,
      }));
      onRemoteMerged?.(merged.length);
    };
    ch.addEventListener('message', onMessage);
    ui80Store.setState((s) => ({ ...s, crdtSyncStatus: 'CRDT · Активен' }));
    return () => {
      ch.removeEventListener('message', onMessage);
    };
  } catch {
    return () => {};
  }
}
