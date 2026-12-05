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

  const publicKey = process.env.VITE_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const qstashToken = process.env.QSTASH_TOKEN;
  const internalWebhookSecret = process.env.PUSH_WEBHOOK_SECRET || '';

  const { action, subscription, delaySec = 0, title, body, webhookSecret } = req.body || {};

  if (action === 'register') {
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
  const safeBody = cleanPushText(body, 'Пора выходить на следующий подход 💪', 180);

  if (action === 'schedule') {
    if (!qstashToken) {
      return res.status(503).json({ error: 'Не задан QSTASH_TOKEN в Vercel.' });
    }

    const allowedHost = process.env.VERCEL_URL || req.headers?.host || 'iron-core-sandy.vercel.app';
    const cleanHost = String(allowedHost).replace(/^https?:\/\//, '').replace(/[^a-zA-Z0-9.-]/g, '');
    const targetUrl = `https://${cleanHost}/api/push-notify`;
    const safeDelay = Math.max(1, Math.min(3600, Math.round(Number(delaySec) || 60)));

    const qRes = await fetch(`https://qstash.upstash.io/v2/publish/${targetUrl}`, {
      method: 'POST',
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

    if (!qRes.ok) {
      const errText = await qRes.text();
      return res.status(502).json({ error: `QStash error: ${errText}` });
    }

    return res.status(200).json({ ok: true, scheduled: true, delaySec: safeDelay });
  }

  if (action === 'send') {
    if (internalWebhookSecret && webhookSecret !== internalWebhookSecret) {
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
      return res.status(500).json({ error: err?.message || 'Ошибка отправки Web Push' });
    }
  }

  return res.status(400).json({ error: 'Неизвестное действие' });
}
