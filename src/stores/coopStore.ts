import { useSyncExternalStore } from 'react';
import type { LiveGymPeerState } from '../services/cloudSync';

export type CoopViewMode = 'me' | 'partner' | 'split';
export type CoopRoomMode = 'sync' | 'free';
export type CoopNudgeIconId = 'flame' | 'bolt' | 'trophy';

export interface CoopNudgeMessage {
  from: string;
  label: string;
  icon?: CoopNudgeIconId;
  at: number;
}

/**
 * Maps incoming wire reaction emoji codes (backward compatibility with older clients)
 * or text labels to a clean vector icon identifier without rendering raw emoji.
 */
export function resolveCoopNudgeIcon(emoji?: string, label?: string): CoopNudgeIconId | undefined {
  const cp = emoji ? emoji.codePointAt(0) : undefined;
  if (cp === 0x1f525 || cp === 0x1f4aa || cp === 0x1f9be) return 'flame';
  if (cp === 0x26a1) return 'bolt';
  if (cp === 0x1f3c6) return 'trophy';

  const normalized = (label || '').trim().toLowerCase();
  if (!normalized) return undefined;
  if (/рекорд|\bpr\b/.test(normalized)) return 'trophy';
  if (/л[её]гк/.test(normalized)) return 'bolt';
  if (/мощ/.test(normalized)) return 'flame';
  return undefined;
}

export interface CoopPairHistory {
  roomCode: string;
  partnerName: string;
  sessionsCount: number;
  totalTonnageKg: number;
  lastDate: string;
}

export interface CoopStoreSnapshot {
  peers: LiveGymPeerState[];
  activePeerIdx: number;
  viewMode: CoopViewMode;
  roomMode: CoopRoomMode;
  oneBarMode: boolean;
  turnOwner: string | null;
  turnUpdatedAt: number;
  isConnected: boolean;
  roomCode: string;
  pairHistory: Record<string, CoopPairHistory>;
  lastNudge: CoopNudgeMessage | null;
}

const HISTORY_STORAGE_KEY = 'ironcore_coop_history_v1';

function loadPairHistory(): Record<string, CoopPairHistory> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePairHistory(history: Record<string, CoopPairHistory>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {}
}

let state: CoopStoreSnapshot = {
  peers: [],
  activePeerIdx: 0,
  viewMode: 'me',
  roomMode: 'sync',
  oneBarMode: false,
  turnOwner: null,
  turnUpdatedAt: 0,
  isConnected: false,
  roomCode: '',
  pairHistory: loadPairHistory(),
  lastNudge: null,
};

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

export const coopStore = {
  getSnapshot: (): CoopStoreSnapshot => state,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  setPeers: (peers: LiveGymPeerState[]) => {
    const nextIdx = peers.length === 0 ? 0 : Math.min(state.activePeerIdx, peers.length - 1);
    // Last-Write-Wins sync for turnOwner from incoming peer states
    let nextTurnOwner = state.turnOwner;
    let nextTurnUpdatedAt = state.turnUpdatedAt;
    for (const p of peers) {
      if (p.turnOwner && (p.turnUpdatedAt || 0) > nextTurnUpdatedAt) {
        nextTurnOwner = p.turnOwner;
        nextTurnUpdatedAt = p.turnUpdatedAt || Date.now();
      }
    }
    state = {
      ...state,
      peers,
      activePeerIdx: nextIdx,
      turnOwner: nextTurnOwner,
      turnUpdatedAt: nextTurnUpdatedAt,
    };
    emit();
  },
  setActivePeerIdx: (idx: number) => {
    const clamped = state.peers.length === 0 ? 0 : Math.max(0, Math.min(idx, state.peers.length - 1));
    if (clamped === state.activePeerIdx) return;
    state = { ...state, activePeerIdx: clamped };
    emit();
  },
  setViewMode: (viewMode: CoopViewMode) => {
    if (state.viewMode === viewMode) return;
    state = { ...state, viewMode };
    emit();
  },
  setRoomMode: (roomMode: CoopRoomMode) => {
    if (state.roomMode === roomMode) return;
    state = { ...state, roomMode };
    emit();
  },
  setOneBarMode: (oneBarMode: boolean) => {
    if (state.oneBarMode === oneBarMode) return;
    state = { ...state, oneBarMode };
    emit();
  },
  setLastNudge: (nudge: CoopNudgeMessage | null) => {
    state = { ...state, lastNudge: nudge };
    emit();
  },
  setTurnOwner: (turnOwner: string | null, updatedAt = Date.now()) => {
    if (updatedAt < state.turnUpdatedAt) return;
    state = { ...state, turnOwner, turnUpdatedAt: updatedAt };
    emit();
  },
  recordCoopSession: (roomCode: string, partnerName: string, combinedTonnageKg: number) => {
    const key = (roomCode || 'GYM77A').toUpperCase();
    const today = new Date().toISOString().slice(0, 10);
    const prev = state.pairHistory[key];
    // Avoid double-counting the same day for the same room
    if (prev && prev.lastDate === today) {
      const updated: CoopPairHistory = {
        ...prev,
        partnerName: partnerName || prev.partnerName,
        totalTonnageKg: Math.max(prev.totalTonnageKg, Math.round(combinedTonnageKg)),
      };
      const nextHistory = { ...state.pairHistory, [key]: updated };
      savePairHistory(nextHistory);
      state = { ...state, pairHistory: nextHistory };
      emit();
      return;
    }
    const nextEntry: CoopPairHistory = {
      roomCode: key,
      partnerName: partnerName || prev?.partnerName || 'Напарник',
      sessionsCount: (prev?.sessionsCount || 0) + 1,
      totalTonnageKg: (prev?.totalTonnageKg || 0) + Math.round(combinedTonnageKg),
      lastDate: today,
    };
    const nextHistory = { ...state.pairHistory, [key]: nextEntry };
    savePairHistory(nextHistory);
    state = { ...state, pairHistory: nextHistory };
    emit();
  },
  setConnection: (isConnected: boolean, roomCode = '') => {
    state = {
      ...state,
      isConnected,
      roomCode: isConnected ? roomCode.toUpperCase() : state.roomCode,
      peers: isConnected ? state.peers : [],
      viewMode: isConnected ? state.viewMode : 'me',
      turnOwner: isConnected ? state.turnOwner : null,
      turnUpdatedAt: isConnected ? state.turnUpdatedAt : 0,
    };
    emit();
  },
  reset: () => {
    state = {
      ...state,
      peers: [],
      activePeerIdx: 0,
      viewMode: 'me',
      turnOwner: null,
      turnUpdatedAt: 0,
      isConnected: false,
      lastNudge: null,
    };
    emit();
  },
};

export function useCoopStore(): CoopStoreSnapshot {
  return useSyncExternalStore(coopStore.subscribe, coopStore.getSnapshot, coopStore.getSnapshot);
}

export function useCoopSelector<T>(selector: (state: CoopStoreSnapshot) => T): T {
  return useSyncExternalStore(
    coopStore.subscribe,
    () => selector(coopStore.getSnapshot()),
    () => selector(coopStore.getSnapshot())
  );
}
