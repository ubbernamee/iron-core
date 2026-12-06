declare const process: { env: Record<string, string | undefined> };

const memoryBuckets = new Map<string, number[]>();

export function getClientIp(req: { headers?: Record<string, unknown>; socket?: { remoteAddress?: string } }): string {
  const forwarded = String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req.socket?.remoteAddress || 'unknown';
}

export async function checkDistributedRateLimit(
  namespace: string,
  identifier: string,
  maxReq: number,
  windowSec: number
): Promise<boolean> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;
  const key = `ic:rl:${namespace}:${identifier}`;

  // Use distributed Upstash Redis REST API when configured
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

export async function verifySupabaseJwt(
  req: { headers?: Record<string, unknown> }
): Promise<{ ok: boolean; userId?: string; enforced: boolean }> {
  const requireAuth = process.env.REQUIRE_API_AUTH === 'true';
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  const authHeader = String(req.headers?.authorization || req.headers?.Authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    return { ok: !requireAuth, enforced: requireAuth };
  }

  if (!supabaseUrl || !supabaseAnon) {
    return { ok: !requireAuth, enforced: requireAuth };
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
      return { ok: !requireAuth, enforced: requireAuth };
    }
    const user = (await res.json()) as { id?: string };
    return { ok: Boolean(user?.id), userId: user?.id, enforced: requireAuth };
  } catch {
    return { ok: !requireAuth, enforced: requireAuth };
  }
}
