import { checkDistributedRateLimit, getClientIp, verifySupabaseJwt } from './_security';
declare const process: { env: Record<string, string | undefined> };
// @ts-ignore
import webpush from 'web-push';

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.apple.com',
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  '.notify.windows.com',
];

function isValidPushSubscription(sub: any): boolean {
  if (!sub || typeof sub !== 'object') return false;
  if (typeof sub.endpoint !== 'string') return false;
  try {
    const u = new URL(sub.endpoint);
    if (u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host === suffix.replace(/^\./, '') || host.endsWith(suffix)
    );
  } catch {
    return false;
  }
}

const pushIpHits = new Map<string, number[]>();
function isPushRateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (pushIpHits.get(ip) || []).filter((ts) => now - ts < 60_000);
  if (hits.length >= 20) {
    pushIpHits.set(ip, hits);
    return true;
  }
  hits.push(now);
  pushIpHits.set(ip, hits);
  if (pushIpHits.size > 500) {
    const first = pushIpHits.keys().next().value;
    if (first) pushIpHits.delete(first);
  }
  return false;
}

function timingSafeMatch(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function cleanPushText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/<\/?[^>]*>/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || fallback;
}

export default async function handler(req: any, res: any) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const contentType = String(req.headers?.['content-type'] || '');
  if (!contentType.includes('application/json')) {
    return res.status(415).json({ error: 'Unsupported Media Type' });
  }

  const clientIp = getClientIp(req);
  const isWebhookSend = req.body?.action === 'send';
  let rlKey = clientIp;
  if (!isWebhookSend) {
    const auth = await verifySupabaseJwt(req);
    if (!auth.ok) {
      return res.status(401).json({ error: 'Требуется авторизация.' });
    }
    rlKey = auth.userId || clientIp;
  }
  if (await checkDistributedRateLimit('push', rlKey, 20, 60)) {
    return res.status(429).json({ error: 'Слишком много push-запросов. Подожди минуту.' });
  }

  const publicKey = process.env.VITE_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const qstashToken = process.env.QSTASH_TOKEN;
  const internalWebhookSecret = process.env.PUSH_WEBHOOK_SECRET || '';

  const { action, subscription, delaySec = 0, title, body, webhookSecret } = req.body || {};

  if (action === 'register') {
    const fetchSite = String(req.headers?.['sec-fetch-site'] || '');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
      return res.status(403).json({ error: 'Cross-site requests are forbidden' });
    }
    if (!isValidPushSubscription(subscription)) {
      return res.status(400).json({ error: 'Некорректный Push-endpoint.' });
    }
    return res.status(200).json({ ok: true, registered: true });
  }

  if (!publicKey || !privateKey) {
    return res.status(503).json({ error: 'Не заданы VAPID-ключи в Vercel.' });
  }

  if (!isValidPushSubscription(subscription)) {
    return res.status(400).json({ error: 'Некорректный или небезопасный объект подписки.' });
  }

  const safeTitle = cleanPushText(title, 'IRON CORE · Отдых завершён!', 80);
  const safeBody = cleanPushText(body, 'Пора выходить на следующий подход', 180);

  if (action === 'schedule') {
    const fetchSite = String(req.headers?.['sec-fetch-site'] || '');
    if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
      return res.status(403).json({ error: 'Cross-site requests are forbidden' });
    }
    if (!qstashToken || !internalWebhookSecret) {
      return res.status(503).json({ error: 'Не заданы QSTASH_TOKEN или PUSH_WEBHOOK_SECRET в Vercel.' });
    }

    // Never trust client-controlled req.headers.host when forwarding internalWebhookSecret
    const trustedHost = process.env.APP_PUBLIC_HOST || process.env.VERCEL_URL || 'iron-core-sandy.vercel.app';
    const cleanHost = String(trustedHost).replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9.-]/g, '');
    if (!cleanHost) {
      return res.status(500).json({ error: 'Некорректная конфигурация хоста.' });
    }
    const targetUrl = `https://${cleanHost}/api/push-notify`;
    const safeDelay = Math.max(1, Math.min(3600, Math.round(Number(delaySec) || 60)));

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    let qRes: Response;
    try {
      qRes = await fetch(`https://qstash.upstash.io/v2/publish/${targetUrl}`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${qstashToken}`,
          'Content-Type': 'application/json',
          'Upstash-Delay': `${safeDelay}s`,
        },
        body: JSON.stringify({
          action: 'send',
          subscription,
          title: safeTitle,
          body: safeBody,
          webhookSecret: internalWebhookSecret,
        }),
      });
    } catch {
      return res.status(504).json({ error: 'Таймаут планировщика уведомлений' });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!qRes.ok) {
      const errText = await qRes.text();
      return res.status(502).json({ error: 'Ошибка планировщика уведомлений' });
    }

    return res.status(200).json({ ok: true, scheduled: true, delaySec: safeDelay });
  }

  if (action === 'send') {
    if (!internalWebhookSecret || typeof webhookSecret !== 'string' || !timingSafeMatch(webhookSecret, internalWebhookSecret)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    try {
      webpush.setVapidDetails('mailto:ironcore@app.local', publicKey, privateKey);
      await webpush.sendNotification(
        subscription,
        JSON.stringify({
          title: safeTitle,
          body: safeBody,
        })
      );
      return res.status(200).json({ ok: true, sent: true });
    } catch (err: any) {
      return res.status(500).json({ error: 'Ошибка отправки Web Push' });
    }
  }

  return res.status(400).json({ error: 'Неизвестное действие' });
}
