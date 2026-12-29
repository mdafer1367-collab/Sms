import { GatewaySettings } from '../types';

function isLocalPhoneAddress(urlStr: string): boolean {
  try {
    const u = new URL(urlStr);
    const h = u.hostname.toLowerCase();
    return (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h.startsWith('192.168.') ||
      h.startsWith('10.')
    );
  } catch {
    return false;
  }
}

export interface GatewayDispatchResult {
  ok: boolean;
  error?: string;
  isProxyAuthError?: boolean;
}

export async function dispatchGatewayRequest(
  settings: GatewaySettings,
  payload: { phone?: string; message?: string; name?: string; isTest?: boolean }
): Promise<GatewayDispatchResult> {
  const raw = settings.gatewayUrl.trim();
  if (!raw) {
    return { ok: false, error: 'آدرس پل گوشی وارد نشده است.' };
  }

  const urlMatch = raw.match(/https?:\/\/[^\s"'<>]+/i);
  let urlStr = urlMatch ? urlMatch[0] : raw;
  if (!/^https?:\/\//i.test(urlStr)) {
    urlStr = `https://${urlStr}`;
  }

  // Local phone servers (Termux / LAN) must be called directly from the phone browser
  if (isLocalPhoneAddress(urlStr)) {
    try {
      const headers: Record<string, string> = {};
      if (settings.gatewayAuthHeader.trim()) {
        headers['Authorization'] = settings.gatewayAuthHeader.trim();
      }

      if (settings.gatewayMethod === 'GET') {
        const finalUrl = new URL(urlStr);
        if (!payload.isTest) {
          if (payload.phone) finalUrl.searchParams.set('phone', payload.phone);
          if (payload.message)
            finalUrl.searchParams.set('message', payload.message);
          if (payload.name) finalUrl.searchParams.set('name', payload.name);
        }
        const res = await fetch(finalUrl.toString(), {
          method: payload.isTest ? 'OPTIONS' : 'GET',
          headers,
        });
        if (!res.ok && res.status !== 204) {
          return { ok: false, error: `کد خطای ${res.status}` };
        }
        return { ok: true };
      } else {
        headers['Content-Type'] = 'application/json';
        let fetchBody: string;
        if (settings.gatewayPreset === 'smsgate') {
          let formattedPhone = String(payload.phone || '').trim();
          if (/^09\d{9}$/.test(formattedPhone)) {
            formattedPhone = `+98${formattedPhone.slice(1)}`;
          }
          const bodyObj: Record<string, unknown> = {
            textMessage: { text: payload.message || '' },
            phoneNumbers: formattedPhone ? [formattedPhone] : [],
          };
          if (settings.simNumber && settings.simNumber >= 1) {
            bodyObj.simNumber = settings.simNumber;
          }
          fetchBody = JSON.stringify(bodyObj);
        } else {
          fetchBody = JSON.stringify(
            payload.isTest
              ? { test: true }
              : {
                  to: payload.phone,
                  phone: payload.phone,
                  message: payload.message,
                  text: payload.message,
                  name: payload.name || '',
                }
          );
        }
        const res = await fetch(urlStr, {
          method: payload.isTest ? 'OPTIONS' : 'POST',
          headers,
          body: payload.isTest ? undefined : fetchBody,
        });
        if (!res.ok && res.status !== 204) {
          return { ok: false, error: `کد خطای ${res.status}` };
        }
        return { ok: true };
      }
    } catch {
      return {
        ok: false,
        error: 'ارتباط با سرور محلی گوشی برقرار نشد (احتمال مسدود شدن HTTP از صفحه HTTPS یا خاموش بودن سرویس).',
      };
    }
  }

  // Public HTTPS webhooks (e.g., MacroDroid / SMS Gateway) go through our server relay to avoid CORS blocks
  try {
    const res = await fetch('/api/gateway-send', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        gatewayUrl: urlStr,
        preset: settings.gatewayPreset,
        method: settings.gatewayMethod,
        authHeader: settings.gatewayAuthHeader,
        username: settings.gatewayUsername,
        password: settings.gatewayPassword,
        simNumber: settings.simNumber,
        phone: payload.phone,
        message: payload.message,
        name: payload.name || '',
        isTest: Boolean(payload.isTest),
      }),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      if ((res.status === 401 || res.status === 403) && !data?.error) {
        return {
          ok: false,
          isProxyAuthError: true,
          error:
            'نشست پیش‌نمایش منقضی شده یا مرورگر در حالت iframe اجازه ارسال نداده است (۴۰۳). صفحه را رفرش کنید یا برنامه را در تب مستقل باز کنید.',
        };
      }
      return {
        ok: false,
        error: data?.error || `خطای سرور (${res.status})`,
      };
    }
    return { ok: true };
  } catch {
    return { error: 'خطا در برقراری ارتباط با سرور واسط.', ok: false };
  }
}
