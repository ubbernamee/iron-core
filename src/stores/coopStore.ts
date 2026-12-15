import { useSyncExternalStore } from 'react';
import type { LiveGymPeerState } from '../services/cloudSync';

export type CoopViewMode = 'me' | 'partner' | 'split';
export type CoopRoomMode = 'sync' | 'free';

export interface CoopStoreSnapshot {
  peers: LiveGymPeerState[];
  activePeerIdx: number;
  viewMode: CoopViewMode;
  roomMode: CoopRoomMode;
  oneBarMode: boolean;
  isConnected: boolean;
  roomCode: string;
}

let state: CoopStoreSnapshot = {
  peers: [],
  activePeerIdx: 0,
  viewMode: 'me',
  roomMode: 'sync',
  oneBarMode: false,
  isConnected: false,
  roomCode: '',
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
    state = { ...state, peers, activePeerIdx: nextIdx };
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
  setConnection: (isConnected: boolean, roomCode = '') => {
    state = {
      ...state,
      isConnected,
      roomCode: isConnected ? roomCode : state.roomCode,
      peers: isConnected ? state.peers : [],
      viewMode: isConnected ? state.viewMode : 'me',
    };
    emit();
  },
  reset: () => {
    state = {
      ...state,
      peers: [],
      activePeerIdx: 0,
      viewMode: 'me',
      isConnected: false,
    };
    emit();
  },
};

export function useCoopStore(): CoopStoreSnapshot {
  return useSyncExternalStore(coopStore.subscribe, coopStore.getSnapshot, coopStore.getSnapshot);
}
