/**
 * IRON CORE 8.0 — External Reactive Stores (useSyncExternalStore)
 *
 * Isolates modal/lab/onboarding/telemetry state outside App.tsx so toggling the Lab,
 * Onboarding, ACWR, or LVP telemetry never triggers a root App.tsx re-render.
 */

import { useSyncExternalStore } from 'react';
import { AcwrReport } from '../engine/acwrEngine';
import { LvpSample, loadLvpSamples, saveLvpSample } from '../engine/lvpEngine';

type Listener = () => void;

function createExternalStore<T>(initial: T) {
  let state = initial;
  const listeners = new Set<Listener>();

  const emit = () => {
    listeners.forEach((l) => l());
  };

  return {
    getSnapshot: (): T => state,
    setState: (updater: T | ((prev: T) => T)) => {
      const next = typeof updater === 'function' ? (updater as (p: T) => T)(state) : updater;
      if (Object.is(next, state)) return;
      state = next;
      emit();
    },
    subscribe: (listener: Listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// 1. UI / Lab / Onboarding Store
export interface AppUI80State {
  isLabOpen: boolean;
  labInitialTab: 'video' | 'photos';
  isOnboardingOpen: boolean;
  isTourOpen: boolean;
  tourGender: 'male' | 'female';
  tourMode: 'full' | 'quick';
  crdtSyncStatus: string;
}

const ONBOARDING_FLAG_KEY = 'ironcore_onboarded_v8';

export function hasCompletedOnboarding(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(ONBOARDING_FLAG_KEY) === '1';
  } catch {
    return true;
  }
}

export function markOnboardingCompleted(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ONBOARDING_FLAG_KEY, '1');
    }
  } catch {}
  ui80Store.setState((s) => ({ ...s, isOnboardingOpen: false }));
}

export const ui80Store = createExternalStore<AppUI80State>({
  isLabOpen: false,
  labInitialTab: 'video',
  isOnboardingOpen: false,
  isTourOpen: false,
  tourGender: 'male',
  tourMode: 'full',
  crdtSyncStatus: 'Локальный журнал',
});

export function openLabModal(tab: 'video' | 'photos' = 'video'): void {
  ui80Store.setState((s) => ({ ...s, isLabOpen: true, labInitialTab: tab }));
}

export function closeLabModal(): void {
  ui80Store.setState((s) => ({ ...s, isLabOpen: false }));
}

export function openOnboardingModal(): void {
  ui80Store.setState((s) => ({ ...s, isOnboardingOpen: true, isTourOpen: false }));
}

export function openOnboardingTour(
  gender?: 'male' | 'female',
  mode: 'full' | 'quick' = 'full'
): void {
  ui80Store.setState((s) => ({
    ...s,
    isOnboardingOpen: false,
    isTourOpen: true,
    tourGender: gender ?? s.tourGender,
    tourMode: mode,
  }));
}

export function closeOnboardingTour(): void {
  ui80Store.setState((s) => ({ ...s, isTourOpen: false }));
}

export function useAppUI80(): AppUI80State {
  return useSyncExternalStore(ui80Store.subscribe, ui80Store.getSnapshot, ui80Store.getSnapshot);
}

export function useAppUI80Selector<T>(selector: (state: AppUI80State) => T): T {
  return useSyncExternalStore(
    ui80Store.subscribe,
    () => selector(ui80Store.getSnapshot()),
    () => selector(ui80Store.getSnapshot())
  );
}

// 2. Telemetry Store (ACWR + LVP Samples)
export interface Telemetry80State {
  acwr: AcwrReport | null;
  lvpSamples: LvpSample[];
}

export const telemetry80Store = createExternalStore<Telemetry80State>({
  acwr: null,
  lvpSamples: loadLvpSamples(),
});

export function recordLvpMeasurement(
  exerciseName: string,
  weightKg: number,
  velocityMs: number
): LvpSample[] {
  const updated = saveLvpSample(exerciseName, weightKg, velocityMs);
  telemetry80Store.setState((s) => ({ ...s, lvpSamples: updated }));
  return updated;
}

export function setAcwrReport(report: AcwrReport): void {
  telemetry80Store.setState((s) => ({ ...s, acwr: report }));
}

export function useTelemetry80(): Telemetry80State {
  return useSyncExternalStore(
    telemetry80Store.subscribe,
    telemetry80Store.getSnapshot,
    telemetry80Store.getSnapshot
  );
}

export function useTelemetry80Selector<T>(selector: (state: Telemetry80State) => T): T {
  return useSyncExternalStore(
    telemetry80Store.subscribe,
    () => selector(telemetry80Store.getSnapshot()),
    () => selector(telemetry80Store.getSnapshot())
  );
}
