import {
  applyApiSecurityHeaders,
  checkDistributedRateLimit,
  getClientIp,
  verifyTrustedRequestOrigin,
} from './_security.js';

declare const process: { env: Record<string, string | undefined> };

function escapeTgHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function summarizeDevice(ua: string): string {
  if (/iPhone/i.test(ua)) {
    const osMatch = ua.match(/OS (\d+_\d+(?:_\d+)?)/i);
    const ver = osMatch ? osMatch[1].replace(/_/g, '.') : '';
    const isTg = /Telegram/i.test(ua) ? ' (Telegram WebView)' : '';
    return `iPhone${ver ? ` · iOS ${ver}` : ''}${isTg}`;
  }
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android';
  return ua.slice(0, 64) || 'Unknown device';
}

export default async function handler(req: any, res: any) {
  applyApiSecurityHeaders(res);

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!verifyTrustedRequestOrigin(req, false)) {
    return res.status(403).json({ error: 'Forbidden origin' });
  }

  const ip = getClientIp(req);
  if (await checkDistributedRateLimit('telemetry', ip, 10, 60)) {
    return res.status(429).json({ error: 'Rate limit exceeded' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const ua = String(req.headers?.['user-agent'] || '').slice(0, 180);
  const payload = {
    app: 'IRON CORE 8.1.2 (Beta)',
    ts: new Date().toISOString(),
    source: String(body.source || 'unknown').slice(0, 24),
    module: String(body.module || 'app').slice(0, 48),
    message: String(body.message || '').slice(0, 320),
    device: summarizeDevice(ua),
    ua,
  };

  const tasks: Promise<unknown>[] = [];

  // 1. Direct Telegram Bot Alert (set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID in Vercel)
  const tgToken = process.env.TELEGRAM_BOT_TOKEN;
  const tgChatId = process.env.TELEGRAM_CHAT_ID;
  if (tgToken && tgChatId) {
    const text = [
      `<b>IRON CORE · Crash Alert</b>`,
      `<b>Устройство:</b> ${escapeTgHtml(payload.device)}`,
      `<b>Модуль:</b> <code>${escapeTgHtml(payload.module)}</code> (${escapeTgHtml(payload.source)})`,
      `<b>Ошибка:</b> <code>${escapeTgHtml(payload.message)}</code>`,
      `<i>${escapeTgHtml(payload.ts)}</i>`,
    ].join('\n');

    tasks.push(
      fetch(`https://api.telegram.org/bot${encodeURIComponent(tgToken)}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: tgChatId,
          text,
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        }),
      }).catch(() => {})
    );
  }

  // 2. Optional generic webhook (Make / n8n / Slack / custom)
  const webhookUrl = process.env.TELEMETRY_WEBHOOK_URL;
  if (webhookUrl) {
    tasks.push(
      fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      }).catch(() => {})
    );
  }

  if (tasks.length > 0) {
    await Promise.allSettled(tasks);
  }

  return res.status(202).json({ ok: true });
}
