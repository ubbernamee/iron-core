/**
 * IRON CORE 8.1 — External PRO Entitlements, Cloud Sync Status & Soft Paywall Store
 *
 * Uses React 18 useSyncExternalStore so toggling the paywall, legal docs, or updating
 * cloud sync status never triggers unnecessary App.tsx re-renders.
 */

import { useSyncExternalStore } from 'react';
import { getCloudAccessToken, isCloudConfigured } from '../services/cloudSync';

export type ProTier = 'free' | 'pro_monthly' | 'pro_annual' | 'pro_lifetime';
export type CloudSyncState = 'idle' | 'syncing' | 'saved' | 'offline' | 'error';
export type LegalTabId = 'privacy' | 'consent' | 'terms' | 'subscription';

export interface ProEntitlement {
  tier: ProTier;
  status: 'active' | 'trialing' | 'canceled' | 'expired';
  isPro: boolean;
  betaMode: boolean;
  expiresAt: string | null;
  aiUsed: number;
  aiLimit: number;
  period: string;
  verifiedAt: number | null;
}

export function isBetaAccessMode(): boolean {
  try {
    const flag = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_BETA_MODE;
    return flag !== 'false';
  } catch {
    return true;
  }
}

export interface ProStoreSnapshot {
  entitlement: ProEntitlement;
  cloudSyncState: CloudSyncState;
  lastCloudSyncAt: number | null;
  isPaywallOpen: boolean;
  paywallFeature: string;
  isLegalOpen: boolean;
  legalTab: LegalTabId;
}

const DEFAULT_BETA = isBetaAccessMode();

const DEFAULT_ENTITLEMENT: ProEntitlement = {
  tier: 'free',
  status: 'active',
  isPro: DEFAULT_BETA,
  betaMode: DEFAULT_BETA,
  expiresAt: null,
  aiUsed: 0,
  aiLimit: DEFAULT_BETA ? 40 : 10,
  period: new Date().toISOString().slice(0, 7),
  verifiedAt: null,
};

let snapshot: ProStoreSnapshot = {
  entitlement: { ...DEFAULT_ENTITLEMENT },
  cloudSyncState: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
  lastCloudSyncAt: null,
  isPaywallOpen: false,
  paywallFeature: '',
  isLegalOpen: false,
  legalTab: 'privacy',
};

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((l) => l());
}

function updateState(updater: (prev: ProStoreSnapshot) => ProStoreSnapshot): void {
  const next = updater(snapshot);
  if (Object.is(next, snapshot)) return;
  snapshot = next;
  emit();
}

export const proStore = {
  getSnapshot: (): ProStoreSnapshot => snapshot,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useProStore(): ProStoreSnapshot {
  return useSyncExternalStore(proStore.subscribe, proStore.getSnapshot, proStore.getSnapshot);
}

export function useProSelector<T>(selector: (state: ProStoreSnapshot) => T): T {
  return useSyncExternalStore(
    proStore.subscribe,
    () => selector(proStore.getSnapshot()),
    () => selector(proStore.getSnapshot())
  );
}

export function openProPaywall(featureLabel = 'IRON CORE PRO'): void {
  updateState((s) => ({
    ...s,
    isPaywallOpen: true,
    paywallFeature: featureLabel,
  }));
}

export function closeProPaywall(): void {
  updateState((s) => ({ ...s, isPaywallOpen: false }));
}

export function openLegalDocs(tab: LegalTabId = 'privacy'): void {
  updateState((s) => ({
    ...s,
    isLegalOpen: true,
    legalTab: tab,
  }));
}

export function closeLegalDocs(): void {
  updateState((s) => ({ ...s, isLegalOpen: false }));
}

export function setCloudSyncStatus(state: CloudSyncState): void {
  updateState((s) => ({
    ...s,
    cloudSyncState: state,
    lastCloudSyncAt: state === 'saved' ? Date.now() : s.lastCloudSyncAt,
  }));
}

export function recordLocalAiQuotaIncrement(used?: number, limit?: number): void {
  updateState((s) => ({
    ...s,
    entitlement: {
      ...s.entitlement,
      aiUsed: typeof used === 'number' ? used : s.entitlement.aiUsed + 1,
      aiLimit: typeof limit === 'number' ? limit : s.entitlement.aiLimit,
    },
  }));
}

export function formatTierLabel(tier: ProTier, betaMode = false): string {
  if (tier === 'pro_lifetime') return 'PRO · Навсегда';
  if (tier === 'pro_annual') return 'PRO · Годовой';
  if (tier === 'pro_monthly') return 'PRO · Месячный';
  if (betaMode) return 'BETA · Всё открыто';
  return 'Free';
}

export function formatCloudSyncLabel(state: CloudSyncState, lastAt: number | null): string {
  if (state === 'syncing') return 'Синхронизация...';
  if (state === 'offline') return 'Офлайн · Локальная запись';
  if (state === 'error') return 'Ожидает сеть (в очереди)';
  if (state === 'saved') {
    if (lastAt) {
      const t = new Date(lastAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      return `Всё сохранено в облаке · ${t}`;
    }
    return 'Всё сохранено в облаке';
  }
  return isCloudConfigured() ? 'Облако подключено' : 'Локальное хранилище';
}

/**
 * Fetches server-verified entitlement & AI monthly quota from /api/subscription.
 * Never trusts client-side localStorage for paid access.
 */
export async function refreshEntitlementFromServer(): Promise<ProEntitlement> {
  if (typeof window === 'undefined' || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    setCloudSyncStatus('offline');
    return snapshot.entitlement;
  }

  try {
    const token = await getCloudAccessToken(false);
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch('/api/subscription', { method: 'GET', headers });
    if (!res.ok) return snapshot.entitlement;
    const data = (await res.json()) as Partial<ProEntitlement>;
    const beta = typeof data.betaMode === 'boolean' ? data.betaMode : isBetaAccessMode();
    const nextEnt: ProEntitlement = {
      tier:
        data.tier === 'pro_monthly' || data.tier === 'pro_annual' || data.tier === 'pro_lifetime'
          ? data.tier
          : 'free',
      status:
        data.status === 'trialing' || data.status === 'canceled' || data.status === 'expired'
          ? data.status
          : 'active',
      isPro: Boolean(data.isPro) || beta,
      betaMode: beta,
      expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
      aiUsed: typeof data.aiUsed === 'number' ? data.aiUsed : 0,
      aiLimit: typeof data.aiLimit === 'number' ? data.aiLimit : beta ? 40 : data.isPro ? 180 : 10,
      period: typeof data.period === 'string' ? data.period : DEFAULT_ENTITLEMENT.period,
      verifiedAt: Date.now(),
    };
    updateState((s) => ({ ...s, entitlement: nextEnt }));
    return nextEnt;
  } catch {
    return snapshot.entitlement;
  }
}

export function _resetProStoreForTests(): void {
  snapshot = {
    entitlement: { ...DEFAULT_ENTITLEMENT },
    cloudSyncState: 'idle',
    lastCloudSyncAt: null,
    isPaywallOpen: false,
    paywallFeature: '',
    isLegalOpen: false,
    legalTab: 'privacy',
  };
}
