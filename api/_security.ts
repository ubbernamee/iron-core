declare const process: { env: Record<string, string | undefined> };

const memoryBuckets = new Map<string, number[]>();

export function applyApiSecurityHeaders(res: any): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
}

function sanitizeIp(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-fA-F0-9.:]/g, '').slice(0, 64);
  return cleaned || 'unknown';
}

/**
 * Extracts client IP prioritizing trusted Vercel edge headers to prevent
 * X-Forwarded-For spoofing bypasses against rate limiting.
 */
export function getClientIp(req: {
  headers?: Record<string, unknown>;
  socket?: { remoteAddress?: string };
}): string {
  const vercelFwd = String(req.headers?.['x-vercel-forwarded-for'] || '').split(',')[0].trim();
  if (vercelFwd) return sanitizeIp(vercelFwd);

  const realIp = String(req.headers?.['x-real-ip'] || '').trim();
  if (realIp) return sanitizeIp(realIp);

  const forwarded = String(req.headers?.['x-forwarded-for'] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (forwarded.length > 0) {
    return sanitizeIp(forwarded[0]);
  }

  return sanitizeIp(String(req.socket?.remoteAddress || 'unknown'));
}

function buildAllowedHosts(): Set<string> {
  const hosts = new Set<string>();
  const envHosts = [
    process.env.APP_PUBLIC_HOST,
    process.env.VERCEL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ];
  for (const h of envHosts) {
    if (!h) continue;
    const clean = h.replace(/^https?:\/\//i, '').split('/')[0].trim().toLowerCase();
    if (clean) hosts.add(clean);
  }
  const extraOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const o of extraOrigins) {
    try {
      hosts.add(new URL(o).host.toLowerCase());
    } catch {
      const clean = o.replace(/^https?:\/\//i, '').split('/')[0].trim().toLowerCase();
      if (clean) hosts.add(clean);
    }
  }
  if (hosts.size === 0) {
    hosts.add('iron-core-sandy.vercel.app');
  }
  if (process.env.NODE_ENV !== 'production') {
    hosts.add('localhost:5173');
    hosts.add('localhost:4173');
    hosts.add('localhost:3000');
    hosts.add('127.0.0.1:5173');
  }
  return hosts;
}

/**
 * Validates Sec-Fetch-Site and Origin/Referer against the trusted host allowlist.
 * Requests with neither Origin nor Referer (e.g. raw scripts) are only allowed
 * when carrying a verified Bearer JWT (or Capacitor native bridge).
 */
export function verifyTrustedRequestOrigin(
  req: { headers?: Record<string, unknown> },
  hasVerifiedJwt: boolean
): boolean {
  const fetchSite = String(req.headers?.['sec-fetch-site'] || '').toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    return false;
  }

  const origin = String(req.headers?.origin || '').trim();
  const referer = String(req.headers?.referer || '').trim();
  const allowedHosts = buildAllowedHosts();
  const reqHost = String(req.headers?.host || '').trim().toLowerCase();
  if (reqHost) allowedHosts.add(reqHost);

  const checkUrl = (rawUrl: string): boolean => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'capacitor:' || parsed.protocol === 'ionic:') {
        return true;
      }
      if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))) {
        return false;
      }
      return allowedHosts.has(parsed.host.toLowerCase());
    } catch {
      return false;
    }
  };

  if (origin) return checkUrl(origin);
  if (referer) return checkUrl(referer);

  // No Origin and no Referer: permit only if authenticated via verified Supabase JWT
  return hasVerifiedJwt;
}

export async function checkDistributedRateLimit(
  namespace: string,
  identifier: string,
  maxReq: number,
  windowSec: number
): Promise<boolean> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const safeId = identifier.replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, 80) || 'unknown';
  const key = `ic:rl:${namespace}:${safeId}`;

  if (redisUrl && redisToken) {
    try {
      const controller = new AbortController();
      const tid = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${redisUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${redisToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', key],
          ['EXPIRE', key, String(windowSec), 'NX'],
        ]),
      });
      clearTimeout(tid);
      if (res.ok) {
        const data = (await res.json()) as Array<{ result?: number }>;
        const count = Number(data?.[0]?.result || 0);
        return count > maxReq;
      }
    } catch {
      // Fallback to in-memory limiter on transient Redis error
    }
  }

  const now = Date.now();
  const windowMs = windowSec * 1000;
  const prev = (memoryBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (prev.length >= maxReq) {
    memoryBuckets.set(key, prev);
    return true;
  }
  prev.push(now);
  memoryBuckets.set(key, prev);
  if (memoryBuckets.size > 500) {
    const first = memoryBuckets.keys().next().value;
    if (first) memoryBuckets.delete(first);
  }
  return false;
}

/**
 * Verifies Supabase Bearer JWT.
 * Fail-closed whenever Supabase env vars are configured (unless ALLOW_ANON_API=true)
 * or when REQUIRE_API_AUTH=true.
 */
export async function verifySupabaseJwt(
  req: { headers?: Record<string, unknown> }
): Promise<{ ok: boolean; userId?: string; enforced: boolean }> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  const hasSupabase = Boolean(supabaseUrl && supabaseAnon);

  const explicitRequire = process.env.REQUIRE_API_AUTH === 'true';
  const explicitAllowAnon = process.env.ALLOW_ANON_API === 'true';
  const enforced = explicitRequire || (hasSupabase && !explicitAllowAnon);

  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return { ok: !enforced, enforced };
  }

  if (!hasSupabase || !supabaseUrl || !supabaseAnon) {
    return { ok: !enforced, enforced };
  }

  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/user`, {
      method: 'GET',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: supabaseAnon,
      },
    });
    clearTimeout(tid);
    if (!res.ok) {
      return { ok: !enforced, enforced };
    }
    const user = (await res.json()) as { id?: string };
    const valid = Boolean(user?.id);
    return { ok: valid || !enforced, userId: user?.id, enforced };
  } catch {
    return { ok: !enforced, enforced };
  }
}

export function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
