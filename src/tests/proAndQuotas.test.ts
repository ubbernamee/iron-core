import { describe, expect, it, beforeEach } from 'vitest';
import {
  _resetProStoreForTests,
  closeLegalDocs,
  closeProPaywall,
  formatCloudSyncLabel,
  formatTierLabel,
  openLegalDocs,
  openProPaywall,
  proStore,
  recordLocalAiQuotaIncrement,
  setCloudSyncStatus,
} from '../stores/proStore';
import { buildCrashReportText, redactSensitiveText } from '../utils/crashLogger';

describe('IRON CORE 8.1 PRO Platform & Diagnostics', () => {
  beforeEach(() => {
    _resetProStoreForTests();
  });

  it('manages soft paywall context and legal modal state without side effects', () => {
    expect(proStore.getSnapshot().isPaywallOpen).toBe(false);
    openProPaywall('AI-сканер еды');
    expect(proStore.getSnapshot().isPaywallOpen).toBe(true);
    expect(proStore.getSnapshot().paywallFeature).toBe('AI-сканер еды');
    closeProPaywall();
    expect(proStore.getSnapshot().isPaywallOpen).toBe(false);

    openLegalDocs('subscription');
    expect(proStore.getSnapshot().isLegalOpen).toBe(true);
    expect(proStore.getSnapshot().legalTab).toBe('subscription');
    closeLegalDocs();
    expect(proStore.getSnapshot().isLegalOpen).toBe(false);
  });

  it('tracks AI quota increments and formats tier & cloud sync status labels', () => {
    recordLocalAiQuotaIncrement(4, 10);
    expect(proStore.getSnapshot().entitlement.aiUsed).toBe(4);
    expect(proStore.getSnapshot().entitlement.aiLimit).toBe(10);

    expect(formatTierLabel('free')).toBe('Free');
    expect(formatTierLabel('free', true)).toBe('BETA · Всё открыто');
    expect(formatTierLabel('pro_annual')).toBe('PRO · Годовой');
    expect(formatTierLabel('pro_lifetime')).toBe('PRO · Навсегда');

    setCloudSyncStatus('saved');
    expect(formatCloudSyncLabel('saved', proStore.getSnapshot().lastCloudSyncAt)).toContain('Всё сохранено в облаке');
    expect(formatCloudSyncLabel('offline', null)).toContain('Офлайн');
  });

  it('redacts sensitive tokens in crash telemetry and outputs IRON CORE 8.1 report', () => {
    const clean = redactSensitiveText('Error for test@mail.com Bearer abc.def.ghi');
    expect(clean).not.toContain('test@mail.com');
    expect(clean).not.toContain('abc.def.ghi');
    expect(buildCrashReportText()).toContain('IRON CORE 8.1');
  });
});
