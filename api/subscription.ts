import {
  applyApiSecurityHeaders,
  checkDistributedRateLimit,
  getClientIp,
  verifySupabaseJwt,
  verifyTrustedRequestOrigin,
} from './_security.js';

declare const process: { env: Record<string, string | undefined> };

const IS_BETA_OPEN = process.env.BETA_FREE_ACCESS !== 'false';
const BETA_AI_LIMIT = Math.max(10, Math.min(200, Number(process.env.AI_BETA_LIMIT || 40) || 40));
const FREE_AI_LIMIT = IS_BETA_OPEN ? BETA_AI_LIMIT : 10;
const PRO_AI_LIMIT = 180;

function currentPeriodYm(): string {
  return new Date().toISOString().slice(0, 7);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function fetchEntitlementFromSupabase(userId: string) {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const period = currentPeriodYm();

  if (!url || !serviceKey) {
    return {
      tier: 'free',
      status: 'active',
      isPro: IS_BETA_OPEN,
      betaMode: IS_BETA_OPEN,
      expiresAt: null as string | null,
      aiUsed: 0,
      aiLimit: FREE_AI_LIMIT,
      period,
    };
  }

  const headers = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    'Content-Type': 'application/json',
  };

  let tier = 'free';
  let status = 'active';
  let expiresAt: string | null = null;
  let aiUsed = 0;

  try {
    const subRes = await fetch(
      `${url}/rest/v1/user_subscriptions?user_id=eq.${encodeURIComponent(userId)}&select=tier,status,expires_at&limit=1`,
      { headers }
    );
    if (subRes.ok) {
      const rows = (await subRes.json()) as Array<{ tier?: string; status?: string; expires_at?: string | null }>;
      if (rows[0]) {
        tier = rows[0].tier || 'free';
        status = rows[0].status || 'active';
        expiresAt = rows[0].expires_at ?? null;
      }
    }
  } catch {}

  try {
    const qRes = await fetch(
      `${url}/rest/v1/ai_usage_quotas?user_id=eq.${encodeURIComponent(userId)}&period_ym=eq.${period}&select=used_count&limit=1`,
      { headers }
    );
    if (qRes.ok) {
      const rows = (await qRes.json()) as Array<{ used_count?: number }>;
      if (rows[0] && typeof rows[0].used_count === 'number') {
        aiUsed = rows[0].used_count;
      }
    }
  } catch {}

  const notExpired = !expiresAt || new Date(expiresAt).getTime() > Date.now();
  const isPro =
    tier !== 'free' &&
    (status === 'active' || status === 'trialing') &&
    (tier === 'pro_lifetime' || notExpired);

  const effectivePro = isPro || IS_BETA_OPEN;
  return {
    tier: isPro ? tier : 'free',
    status,
    isPro: effectivePro,
    betaMode: IS_BETA_OPEN,
    expiresAt,
    aiUsed,
    aiLimit: isPro ? PRO_AI_LIMIT : FREE_AI_LIMIT,
    period,
  };
}

export default async function handler(req: any, res: any) {
  applyApiSecurityHeaders(res);

  if (req.method === 'GET') {
    const auth = await verifySupabaseJwt(req);
    if (!auth.ok || !auth.userId) {
      return res.status(200).json({
        tier: 'free',
        status: 'active',
        isPro: IS_BETA_OPEN,
        betaMode: IS_BETA_OPEN,
        expiresAt: null,
        aiUsed: 0,
        aiLimit: FREE_AI_LIMIT,
        period: currentPeriodYm(),
      });
    }
    if (!verifyTrustedRequestOrigin(req, true)) {
      return res.status(403).json({ error: 'Forbidden origin' });
    }
    const rlKey = auth.userId || getClientIp(req);
    if (await checkDistributedRateLimit('sub-read', rlKey, 30, 60)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    const entitlement = await fetchEntitlementFromSupabase(auth.userId);
    return res.status(200).json(entitlement);
  }

  // Server-to-server Payment Webhook (Stripe / YooKassa / RevenueCat)
  if (req.method === 'POST') {
    const expectedSecret = process.env.SUBSCRIPTION_WEBHOOK_SECRET;
    const providedSecret = String(req.headers?.['x-ironcore-webhook-secret'] || '');
    if (!expectedSecret || !providedSecret || !timingSafeEqualStr(expectedSecret, providedSecret)) {
      return res.status(401).json({ error: 'Invalid webhook signature' });
    }

    const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      return res.status(503).json({ error: 'Supabase service role not configured' });
    }

    const body = req.body || {};
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    const tier = typeof body.tier === 'string' ? body.tier : 'free';
    const status = typeof body.status === 'string' ? body.status : 'active';
    const provider = typeof body.provider === 'string' ? body.provider : 'web';
    const expiresAt = typeof body.expiresAt === 'string' ? body.expiresAt : null;

    if (!userId || !['free', 'pro_monthly', 'pro_annual', 'pro_lifetime'].includes(tier)) {
      return res.status(400).json({ error: 'Invalid subscription payload' });
    }

    const upsertRes = await fetch(`${url}/rest/v1/user_subscriptions`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        user_id: userId,
        tier,
        status,
        provider,
        expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      }),
    });

    if (!upsertRes.ok) {
      return res.status(502).json({ error: 'Failed to update subscription' });
    }
    return res.status(200).json({ ok: true, userId, tier, status });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
