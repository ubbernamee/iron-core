import crypto from 'crypto';
import {
  applyApiSecurityHeaders,
  checkDistributedRateLimit,
  getClientIp,
} from './_security';

declare const process: { env: Record<string, string | undefined> };

type ProTier = 'free' | 'pro_monthly' | 'pro_annual' | 'pro_lifetime';

interface WebhookPayload {
  event?: string;
  userId?: string;
  tier?: ProTier;
  status?: 'active' | 'canceled' | 'expired';
  expiresAt?: string | null;
  provider?: string;
  paymentId?: string;
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (!cleanA || cleanA.length !== cleanB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(cleanA, 'utf8'), Buffer.from(cleanB, 'utf8'));
  } catch {
    return false;
  }
}

export default async function handler(req: any, res: any) {
  applyApiSecurityHeaders(res);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const ip = getClientIp(req);
  if (await checkDistributedRateLimit('pay-webhook', ip, 30, 60)) {
    return res.status(429).json({ error: 'Too many requests' });
  }

  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    return res.status(503).json({ error: 'Payment webhook is not configured on server' });
  }

  const rawBody =
    typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  const providedSig = String(
    req.headers?.['x-ironcore-signature'] ||
      req.headers?.['x-signature'] ||
      ''
  ).replace(/^sha256=/i, '');

  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody, 'utf8')
    .digest('hex');

  if (!timingSafeEqualHex(providedSig, expectedSig)) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }

  let payload: WebhookPayload;
  try {
    payload = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  } catch {
    return res.status(400).json({ error: 'Invalid JSON body' });
  }

  const userId = String(payload.userId || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
    return res.status(400).json({ error: 'Invalid userId' });
  }

  const allowedTiers = new Set<ProTier>(['free', 'pro_monthly', 'pro_annual', 'pro_lifetime']);
  const tier: ProTier = payload.tier && allowedTiers.has(payload.tier) ? payload.tier : 'pro_monthly';
  const status = payload.status === 'canceled' || payload.status === 'expired' ? payload.status : 'active';

  const upsertBody = {
    user_id: userId,
    tier,
    status,
    expires_at: payload.expiresAt ?? null,
    provider: String(payload.provider || 'external').slice(0, 40),
    updated_at: new Date().toISOString(),
  };

  try {
    const sbRes = await fetch(
      `${supabaseUrl.replace(/\/$/, '')}/rest/v1/user_subscriptions?on_conflict=user_id`,
      {
        method: 'POST',
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          'Content-Type': 'application/json',
          Prefer: 'resolution=merge-duplicates',
        },
        body: JSON.stringify(upsertBody),
      }
    );

    if (!sbRes.ok) {
      return res.status(502).json({ error: 'Failed to update subscription in database' });
    }

    return res.status(200).json({ ok: true, userId, tier, status });
  } catch {
    return res.status(502).json({ error: 'Database request failed' });
  }
}
