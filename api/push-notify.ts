import {
  applyApiSecurityHeaders,
  checkDistributedRateLimit,
  getClientIp,
  timingSafeMatch,
  verifySupabaseJwt,
  verifyTrustedRequestOrigin,
} from './_security.js';
declare const process: { env: Record<string, string | undefined> };
// @ts-ignore
import webpush from 'web-push';

const ALLOWED_PUSH_HOST_SUFFIXES = [
  '.push.apple.com',
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  '.notify.windows.com',
];

const BASE64URL_RE = /^[A-Za-z0-9+/_=-]+$/;

function isValidPushSubscription(sub: any): boolean {
  if (!sub || typeof sub !== 'object' || Array.isArray(sub)) return false;
  if (typeof sub.endpoint !== 'string' || sub.endpoint.length > 2048) return false;

  // Validate Web Push encryption keys (p256dh + auth)
  const keys = sub.keys;
  if (!keys || typeof keys !== 'object' || Array.isArray(keys)) return false;
  if (
    typeof keys.p256dh !== 'string' ||
    keys.p256dh.length < 60 ||
    keys.p256dh.length > 140 ||
    !BASE64URL_RE.test(keys.p256dh)
  ) {
    return false;
  }
  if (
    typeof keys.auth !== 'string' ||
    keys.auth.length < 16 ||
    keys.auth.length > 64 ||
    !BASE64URL_RE.test(keys.auth)
  ) {
    return false;
  }

  try {
    const u = new URL(sub.endpoint);
    if (u.protocol !== 'https:') return false;
    if (u.username || u.password) return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PUSH_HOST_SUFFIXES.some(
      (suffix) => host === suffix.replace(/^\./, '') || host.endsWith(suffix)
    );
  } catch {
    return false;
  }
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
  applyApiSecurityHeaders(res);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const contentType = String(req.headers?.['content-type'] || '');
  if (!contentType.includes('application/json')) {
    return res.status(415).json({ error: 'Unsupported Media Type' });
  }

  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Invalid request body' });
  }

  const clientIp = getClientIp(req);
  const { action, subscription, delaySec = 0, title, body } = req.body;
  const isWebhookSend = action === 'send';

  let rlKey = clientIp;
  if (!isWebhookSend) {
    const auth = await verifySupabaseJwt(req);
    if (!auth.ok) {
      return res.status(401).json({ error: 'Требуется авторизация.' });
    }
    if (!verifyTrustedRequestOrigin(req, Boolean(auth.userId))) {
      return res.status(403).json({ error: 'Forbidden origin' });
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

  if (action === 'register') {
    if (!isValidPushSubscription(subscription)) {
      return res.status(400).json({ error: 'Некорректный Push-endpoint или ключи подписки.' });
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
    if (!qstashToken || !internalWebhookSecret) {
      return res.status(503).json({ error: 'Не заданы QSTASH_TOKEN или PUSH_WEBHOOK_SECRET в Vercel.' });
    }

    const trustedHost =
      process.env.APP_PUBLIC_HOST ||
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      process.env.VERCEL_URL ||
      'iron-core-sandy.vercel.app';
    const cleanHost = String(trustedHost).replace(/^https?:\/\//i, '').replace(/[^a-zA-Z0-9.-]/g, '');
    if (!cleanHost) {
      return res.status(500).json({ error: 'Некорректная конфигурация хоста.' });
    }
    const targetUrl = `https://${cleanHost}/api/push-notify`;
    const safeDelay = Math.max(1, Math.min(3600, Math.round(Number(delaySec) || 60)));

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10_000);
    let qRes: Response;
    try {
      // Forward webhook secret in an isolated HTTP header instead of the JSON payload
      qRes = await fetch(`https://qstash.upstash.io/v2/publish/${targetUrl}`, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${qstashToken}`,
          'Content-Type': 'application/json',
          'Upstash-Delay': `${safeDelay}s`,
          'Upstash-Forward-X-IronCore-Webhook-Secret': internalWebhookSecret,
        },
        body: JSON.stringify({
          action: 'send',
          subscription,
          title: safeTitle,
          body: safeBody,
        }),
      });
    } catch {
      return res.status(504).json({ error: 'Таймаут планировщика уведомлений' });
    } finally {
      clearTimeout(timeoutId);
    }

    if (!qRes.ok) {
      return res.status(502).json({ error: 'Ошибка планировщика уведомлений' });
    }

    return res.status(200).json({ ok: true, scheduled: true, delaySec: safeDelay });
  }

  if (action === 'send') {
    const headerSecret = String(req.headers?.['x-ironcore-webhook-secret'] || '');
    if (!internalWebhookSecret || !headerSecret || !timingSafeMatch(headerSecret, internalWebhookSecret)) {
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
    } catch {
      return res.status(500).json({ error: 'Ошибка отправки Web Push' });
    }
  }

  return res.status(400).json({ error: 'Неизвестное действие' });
}
