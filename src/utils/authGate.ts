const AUTH_GATE_KEY = 'ironcore_auth_gate_passed_v1';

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
