import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function isBlockedPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }

  // Block IPv4 private/metadata ranges
  const ipv4Match = lower.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }

  return false;
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const PORT = 3000;

  app.use(express.json({ limit: '1mb' }));

  app.post('/api/gateway-send', async (req, res) => {
    try {
      const {
        gatewayUrl,
        preset = 'macrodroid',
        method = 'POST',
        authHeader = '',
        username = '',
        password = '',
        simNumber,
        phone,
        message,
        name = '',
        isTest = false,
      } = req.body || {};

      if (typeof gatewayUrl !== 'string' || !gatewayUrl.trim()) {
        return res.status(400).json({ error: 'آدرس پل گوشی وارد نشده است.' });
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(gatewayUrl.trim());
      } catch {
        return res.status(400).json({ error: 'فرمت آدرس URL معتبر نیست.' });
      }

      if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
        return res.status(400).json({ error: 'فقط پروتکل HTTP/HTTPS پشتیبانی می‌شود.' });
      }

      if (isBlockedPrivateHost(parsedUrl.hostname)) {
        return res.status(400).json({
          error:
            'آدرس‌های شبکه محلی (127.0.0.1 یا 192.168.x.x) باید مستقیماً از مرورگر گوشی فراخوانی شوند.',
        });
      }

      const headers: Record<string, string> = {};
      if (typeof authHeader === 'string' && authHeader.trim()) {
        headers['Authorization'] = authHeader.trim();
      } else if (
        typeof username === 'string' &&
        username.trim() &&
        typeof password === 'string' &&
        password.trim()
      ) {
        const token = Buffer.from(`${username.trim()}:${password.trim()}`).toString('base64');
        headers['Authorization'] = `Basic ${token}`;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      let targetUrl = parsedUrl.toString();
      if (preset === 'smsgate' && targetUrl.endsWith('/3rdparty/v1/message')) {
        targetUrl = `${targetUrl}s`;
      }

      let fetchInit: RequestInit = {
        method: method === 'GET' ? 'GET' : 'POST',
        headers,
        signal: controller.signal,
      };

      if (preset === 'smsgate' && isTest) {
        targetUrl = targetUrl.replace(/\/messages?$/, '/messages');
        fetchInit = {
          method: 'GET',
          headers,
          signal: controller.signal,
        };
      } else if (method === 'GET') {
        if (!isTest) {
          const finalUrl = new URL(targetUrl);
          if (phone) finalUrl.searchParams.set('phone', String(phone));
          if (message) finalUrl.searchParams.set('message', String(message));
          if (name) finalUrl.searchParams.set('name', String(name));
          targetUrl = finalUrl.toString();
        }
      } else {
        headers['Content-Type'] = 'application/json';
        if (preset === 'smsgate') {
          let formattedPhone = String(phone || '').trim();
          if (/^09\d{9}$/.test(formattedPhone)) {
            formattedPhone = `+98${formattedPhone.slice(1)}`;
          } else if (/^9\d{9}$/.test(formattedPhone)) {
            formattedPhone = `+98${formattedPhone}`;
          }
          const smsGatePayload: Record<string, unknown> = {
            textMessage: { text: String(message || '') },
            phoneNumbers: formattedPhone ? [formattedPhone] : [],
          };
          if (typeof simNumber === 'number' && simNumber >= 1) {
            smsGatePayload.simNumber = simNumber;
          }
          fetchInit.body = JSON.stringify(smsGatePayload);
        } else {
          fetchInit.body = JSON.stringify(
            isTest
              ? { test: true }
              : {
                  to: phone,
                  phone,
                  message,
                  text: message,
                  name,
                }
          );
        }
      }

      const upstreamRes = await fetch(targetUrl, fetchInit);
      clearTimeout(timeout);

      const responseText = await upstreamRes.text().catch(() => '');
      let upstreamDetail = '';
      if (responseText) {
        try {
          const parsedBody = JSON.parse(responseText);
          upstreamDetail = parsedBody?.message || parsedBody?.error || responseText.slice(0, 140);
        } catch {
          upstreamDetail = responseText.slice(0, 140);
        }
      }

      const errorMsg = !upstreamRes.ok
        ? upstreamRes.status === 401 || upstreamRes.status === 403
          ? 'نام کاربری یا رمز عبور (یا توکن احراز هویت) نادرست است.'
          : upstreamRes.status === 404
            ? 'آدرس Webhook یا مسیر سرور پیدا نشد (خطای ۴۰۴).'
            : `خطای ${upstreamRes.status} از سرور مقصد${upstreamDetail ? `: ${upstreamDetail}` : ''}`
        : undefined;

      return res.status(upstreamRes.ok ? 200 : upstreamRes.status).json({
        ok: upstreamRes.ok,
        status: upstreamRes.status,
        error: errorMsg,
        body: responseText.slice(0, 300),
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'AbortError'
          ? 'زمان پاسخ‌گویی پل گوشی به پایان رسید.'
          : 'ارتباط با آدرس پل گوشی برقرار نشد.';
      return res.status(502).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    process.env.DISABLE_HMR ??= 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
