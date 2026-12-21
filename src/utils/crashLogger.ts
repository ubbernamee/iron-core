export interface CrashLogEntry {
  ts: string;
  source: 'onerror' | 'unhandledrejection' | 'boundary';
  module: string;
  message: string;
  stack?: string;
}

const CRASH_STORAGE_KEY = 'ironcore_crash_ring_v1';
const MAX_ENTRIES = 40;

export function redactSensitiveText(input: string): string {
  return String(input || '')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[jwt]')
    .replace(/sk-or-v1-[A-Za-z0-9_-]{12,}/gi, '[api-key]')
    .replace(/sb[p]?_[A-Za-z0-9_-]{12,}/gi, '[sb-key]')
    .replace(/(apikey|token|secret|password)=([^&\s]+)/gi, '$1=[redacted]')
    .replace(/IRON-PROG:[A-Za-z0-9+/=]+/gi, 'IRON-PROG:[redacted]')
    .replace(
      /\biron-[a-z0-9]{4,}-[a-z0-9]{4,}\b(?!\.(?:vercel\.app|netlify\.app|pages\.dev|app|com|ru|io|net|org))/gi,
      (match) => (/^iron-core-/i.test(match) ? match : '[sync-code]')
    )
    .slice(0, 600);
}

export function getCrashLogs(): CrashLogEntry[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CRASH_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordCrashLog(entry: Omit<CrashLogEntry, 'ts'>): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const prev = getCrashLogs();
    const next: CrashLogEntry = {
      ts: new Date().toISOString(),
      source: entry.source,
      module: redactSensitiveText(entry.module).slice(0, 48),
      message: redactSensitiveText(entry.message),
      stack: entry.stack ? redactSensitiveText(entry.stack) : undefined,
    };
    const merged = [next, ...prev].slice(0, MAX_ENTRIES);
    localStorage.setItem(CRASH_STORAGE_KEY, JSON.stringify(merged));
    sendCrashTelemetryBeacon(next);
  } catch {
    // ignore storage errors
  }
}

export function buildCrashReportText(): string {
  const logs = getCrashLogs();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown';
  return JSON.stringify(
    {
      app: 'IRON CORE 8.9',
      generatedAt: new Date().toISOString(),
      ua,
      entries: logs.slice(0, 15),
    },
    null,
    2
  );
}

let installed = false;
export function installGlobalCrashHandlers(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  const isBenignNoise = (msg: string): boolean => {
    const lower = msg.toLowerCase();
    return (
      lower.includes('failed to update a serviceworker') ||
      lower.includes('failed to register a serviceworker') ||
      lower.includes('resizeobserver loop') ||
      lower.includes('aborterror')
    );
  };

  window.addEventListener('error', (ev) => {
    const msg = ev.message || 'Unhandled runtime error';
    if (isBenignNoise(msg)) return;
    recordCrashLog({
      source: 'onerror',
      module: 'window',
      message: msg,
      stack: ev.error instanceof Error ? ev.error.stack : undefined,
    });
  });

  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev.reason;
    const msg = reason instanceof Error ? reason.message : String(reason || 'Unhandled rejection');
    if (isBenignNoise(msg)) return;
    recordCrashLog({
      source: 'unhandledrejection',
      module: 'promise',
      message: msg,
      stack: reason instanceof Error ? reason.stack : undefined,
    });
  });
}

let telemetrySentCount = 0;
function sendCrashTelemetryBeacon(entry: CrashLogEntry): void {
  if (typeof window === 'undefined' || telemetrySentCount >= 3) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  telemetrySentCount += 1;
  const body = JSON.stringify({
    source: entry.source,
    module: entry.module,
    message: entry.message,
  });
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/telemetry', blob);
      return;
    }
    void fetch('/api/telemetry', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

export function clearCrashLogs(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(CRASH_STORAGE_KEY);
    }
  } catch {}
}
