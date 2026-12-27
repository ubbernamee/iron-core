const AUTH_GATE_KEY = 'ironcore_auth_gate_passed_v1';
const PENDING_CONSENTS_KEY = 'ironcore_pending_legal_consents_v1';

export interface PendingLegalConsents {
  termsAcceptedAt: string;
  pdConsentAcceptedAt: string;
}

export function hasPassedAuthGate(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(AUTH_GATE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markAuthGatePassed(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AUTH_GATE_KEY, '1');
    }
  } catch {}
}

export function savePendingLegalConsents(termsAcceptedAt: string, pdConsentAcceptedAt: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(
        PENDING_CONSENTS_KEY,
        JSON.stringify({ termsAcceptedAt, pdConsentAcceptedAt })
      );
    }
  } catch {}
}

export function readPendingLegalConsents(): PendingLegalConsents | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(PENDING_CONSENTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingLegalConsents>;
    if (
      typeof parsed?.termsAcceptedAt === 'string' &&
      typeof parsed?.pdConsentAcceptedAt === 'string'
    ) {
      return {
        termsAcceptedAt: parsed.termsAcceptedAt,
        pdConsentAcceptedAt: parsed.pdConsentAcceptedAt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearPendingLegalConsents(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(PENDING_CONSENTS_KEY);
    }
  } catch {}
}
