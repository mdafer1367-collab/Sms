import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Send,
  Smartphone,
  Terminal,
  Trash2,
  Wifi,
  AlertCircle,
  Package,
} from 'lucide-react';
import {
  GatewaySettings,
  PhoneFormatPreference,
  SmsSeparatorPreference,
  SmsTemplate,
} from '../types';
import { dispatchGatewayRequest } from '../utils/gateway';
import { normalizePhoneNumber, toPersianDigits } from '../utils/phone';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: GatewaySettings;
  templates: SmsTemplate[];
  onUpdateSettings: (next: GatewaySettings) => void;
  onDeleteTemplate: (id: string) => void;
  onRequestExit: () => void;
}

const TERMUX_SCRIPT = `pkg install nodejs termux-api -y
node -e '
const http = require("http");
const { execFile } = require("child_process");
http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.end();
  let body = "";
  req.on("data", c => body += c);
  req.on("end", () => {
    try {
      const { phone, message } = JSON.parse(body || "{}");
      if (!phone || !message) { res.statusCode = 400; return res.end("missing"); }
      execFile("termux-sms-send", ["-n", phone, message], err => {
        res.statusCode = err ? 500 : 200;
        res.end(err ? err.message : "ok");
      });
    } catch { res.statusCode = 400; res.end("bad json"); }
  });
}).listen(8080, "127.0.0.1", () => console.log("SIM Bridge ready on :8080"));
'`;

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  templates,
  onUpdateSettings,
  onDeleteTemplate,
  onRequestExit,
}) => {
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    isProxyAuthError?: boolean;
  } | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testPhone, setTestPhone] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  const handleTestGateway = async (withRealSms: boolean) => {
    if (!settings.gatewayUrl.trim()) {
      setTestResult({
        ok: false,
        message: 'ابتدا آدرس Webhook یا پل گوشی را وارد کنید.',
      });
      return;
    }

    if (withRealSms) {
      const norm = normalizePhoneNumber(testPhone, settings.phoneFormat);
      if (!norm.isValid) {
        setTestResult({
          ok: false,
          message: 'برای تست واقعی، یک شماره موبایل معتبر وارد کنید.',
        });
        return;
      }

      setIsTesting(true);
      setTestResult(null);
      const res = await dispatchGatewayRequest(settings, {
        phone: norm.normalized,
        message: 'پیامک تست خودکار از اپلیکیشن خط‌رسان',
        name: 'تست',
      });
      setIsTesting(false);
      setTestResult(
        res.ok
          ? {
              ok: true,
              message: `درخواست ارسال پیامک تست برای ${norm.normalized} با موفقیت به گوشی ارسال شد.`,
            }
          : {
              ok: false,
              message: res.error || 'ارسال پیامک تست ناموفق بود.',
              isProxyAuthError: res.isProxyAuthError,
            }
      );
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    const res = await dispatchGatewayRequest(settings, { isTest: true });
    setIsTesting(false);
    setTestResult(
      res.ok
        ? {
            ok: true,
            message: 'ارتباط با پل سیم‌کارت گوشی برقرار شد.',
          }
        : {
            ok: false,
            message: res.error || 'ارتباط با پل گوشی برقرار نشد.',
            isProxyAuthError: res.isProxyAuthError,
          }
    );
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(TERMUX_SCRIPT);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-100">تنظیمات خط و پل خودکار</h1>
        <p className="mt-1 text-sm text-stone-400">
          تنظیم نحوه ارسال با اپ پیامک گوشی یا اتصال به پل خودکار اندروید (بدون نیاز به زدن دکمه ارسال در گوگل مسجز)
        </p>
      </div>

      {/* Gateway Method Selector */}
      <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center shrink-0">
            <Wifi className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-stone-100">
              انتخاب برنامه پل سیم‌کارت روی گوشی اندروید
            </h2>
            <p className="mt-1 text-xs text-stone-400 leading-relaxed">
              اگر ساخت ماکرو در MacroDroid برایتان دشوار است، از برنامه رایگان{' '}
              <strong className="text-stone-200">SMS Gateway for Android</strong> استفاده کنید که هیچ تنظیم متغیری ندارد و فقط یک نام کاربری و رمز به شما می‌دهد.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                gatewayPreset: 'smsgate',
                gatewayMethod: 'POST',
                gatewayUrl:
                  settings.gatewayUrl &&
                  !settings.gatewayUrl.includes('trigger.macrodroid.com') &&
                  settings.gatewayUrl !==
                    'https://api.sms-gate.app/3rdparty/v1/message'
                    ? settings.gatewayUrl
                    : 'https://api.sms-gate.app/3rdparty/v1/messages',
              })
            }
            className={`p-3.5 text-right rounded-xl border transition-colors ${
              settings.gatewayPreset === 'smsgate'
                ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                : 'border-[#2d2924] bg-[#13110f] hover:border-[#3e3832] text-stone-300'
            }`}
          >
            <span className="text-xs font-bold block">
              SMS Gateway (ساده‌ترین · بدون ماکرو)
            </span>
            <span className="mt-1 text-[11px] text-stone-400 block">
              فقط نام کاربری و رمز عبور برنامه را وارد کنید
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                gatewayPreset: 'macrodroid',
                gatewayMethod: 'GET',
                gatewayUrl:
                  settings.gatewayUrl ===
                    'https://api.sms-gate.app/3rdparty/v1/message' ||
                  settings.gatewayUrl ===
                    'https://api.sms-gate.app/3rdparty/v1/messages'
                    ? ''
                    : settings.gatewayUrl,
              })
            }
            className={`p-3.5 text-right rounded-xl border transition-colors ${
              settings.gatewayPreset === 'macrodroid'
                ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                : 'border-[#2d2924] bg-[#13110f] hover:border-[#3e3832] text-stone-300'
            }`}
          >
            <span className="text-xs font-bold block">MacroDroid (وب‌هوک)</span>
            <span className="mt-1 text-[11px] text-stone-400 block">
              اجرا با لینک Webhook و متغیرهای محلی
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              onUpdateSettings({
                ...settings,
                gatewayPreset: 'custom',
                gatewayMethod: 'POST',
              })
            }
            className={`p-3.5 text-right rounded-xl border transition-colors ${
              settings.gatewayPreset === 'custom'
                ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                : 'border-[#2d2924] bg-[#13110f] hover:border-[#3e3832] text-stone-300'
            }`}
          >
            <span className="text-xs font-bold block">Termux / سرور دلخواه</span>
            <span className="mt-1 text-[11px] text-stone-400 block">
              ارسال JSON به آدرس محلی یا وب‌هوک شخصی
            </span>
          </button>
        </div>

        {settings.gatewayPreset === 'smsgate' && (
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-stone-300 pt-1">
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1.5">
              <span className="font-bold text-stone-100 block">۱. دانلود فایل APK اصلی</span>
              <span className="block text-stone-400">
                نسخه اصلی رایگان در گوگل‌پلی نیست (با برنامه SMSRelay اشتباه نگیرید). فایل APK را مستقیم از لینک زیر دانلود و نصب کنید:
              </span>
              <a
                href="https://github.com/capcom6/android-sms-gateway/releases"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block font-semibold text-orange-400 hover:underline"
              >
                دانلود از صفحه رسمی GitHub (sms-gate.app) ↗
              </a>
            </li>
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1">
              <span className="font-bold text-stone-100 block">۲. روشن کردن Cloud Server</span>
              <span className="text-stone-400">
                داخل برنامه تیک <strong className="text-stone-200">Cloud Server</strong> را بزنید؛ بلافاصله در همان صفحه <strong className="text-stone-200">Username</strong> و <strong className="text-stone-200">Password</strong> را به شما نمایش می‌دهد.
              </span>
            </li>
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1">
              <span className="font-bold text-stone-100 block">۳. وارد کردن در کادر زیر</span>
              <span className="text-stone-400">
                نام کاربری و رمز را در کادر پایین بنویسید و پیامک تست بفرستید. آدرس سرور به صورت خودکار تنظیم شده است.
              </span>
            </li>
          </ol>
        )}

        {settings.gatewayPreset === 'macrodroid' && (
          <ol className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs text-stone-300 pt-1">
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1">
              <span className="font-bold text-stone-100 block">۱. ساخت متغیرهای محلی</span>
              <span className="text-stone-400">
                در پایین صفحه ماکرو، بخش <strong className="text-stone-200">متغیرهای محلی</strong> روی <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300">+</code> بزنید و دو متغیر متنی دقیقاً به نام{' '}
                <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">phone</code> و{' '}
                <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">message</code> بسازید.
              </span>
            </li>
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1">
              <span className="font-bold text-stone-100 block">۲. بخش محرک‌ها (کادر قرمز)</span>
              <span className="text-stone-400">
                کلمه <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">Webhook</code> را جست‌وجو و <strong className="text-stone-200">Webhook (Url)</strong> را انتخاب کنید. یک نام مثل{' '}
                <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">send_sms</code> بگذارید، پارامترها را به متغیرهای بالا وصل کنید و لینک{' '}
                <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">https://trigger.macrodroid.com/...</code> را کپی کنید.
              </span>
            </li>
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1">
              <span className="font-bold text-stone-100 block">۳. بخش اقدامات (کادر آبی)</span>
              <span className="text-stone-400">
                گزینه <strong className="text-stone-200">ارسال پیامک</strong> را بزنید؛ در کادر شماره تلفن از دکمه <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300">...</code> متغیر{' '}
                <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">{'{lv=phone}'}</code> و در کادر متن{' '}
                <code className="font-mono bg-[#22201d] px-1 rounded text-orange-300" dir="ltr">{'{lv=message}'}</code> را بگذارید.
              </span>
            </li>
            <li className="p-3 bg-[#13110f] border border-[#2d2924] rounded-xl space-y-1">
              <span className="font-bold text-stone-100 block">۴. ذخیره و ثبت لینک در زیر</span>
              <span className="text-stone-400">ماکرو را ذخیره و روشن کنید، سپس لینک کپی‌شده را در کادر زیر وارد نمایید.</span>
            </li>
          </ol>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Android Bridge / Gateway Settings */}
        <div className="lg:col-span-6 bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#2c2722] pb-3">
            <Wifi className="w-4 h-4 text-orange-400" />
            <h2 className="text-sm font-bold text-stone-100">
              تنظیمات اتصال پل خودکار
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-300 mb-1.5">
              آدرس سرور یا لینک Webhook
            </label>
            <input
              type="url"
              dir="ltr"
              value={settings.gatewayUrl}
              onChange={(e) => {
                const val = e.target.value;
                const match = val.match(/https?:\/\/[^\s"'<>]+/i);
                onUpdateSettings({
                  ...settings,
                  gatewayUrl: match ? match[0] : val.trim(),
                });
              }}
              placeholder={
                settings.gatewayPreset === 'smsgate'
                  ? 'https://api.sms-gate.app/3rdparty/v1/messages'
                  : 'https://trigger.macrodroid.com/xxxxxxxx-xxxx-xxxx/send_sms'
              }
              className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 focus:outline-none focus:border-orange-500 text-left"
            />
            {settings.gatewayPreset === 'macrodroid' &&
              settings.gatewayUrl.trim() && (
                <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-stone-400">
                    اگر خطای ۴۰۴ گرفتید، لینک را مستقیم چک کنید:
                  </span>
                  <a
                    href={settings.gatewayUrl.trim()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-orange-400 hover:underline whitespace-nowrap"
                  >
                    باز کردن لینک در تب جدید
                  </a>
                </div>
              )}
          </div>

          {settings.gatewayPreset === 'smsgate' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1.5">
                    نام کاربری (Username)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={settings.gatewayUsername}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        gatewayUsername: e.target.value,
                      })
                    }
                    placeholder="نام کاربری برنامه"
                    className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 text-left focus:outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-stone-300 mb-1.5">
                    رمز عبور (Password)
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    value={settings.gatewayPassword}
                    onChange={(e) =>
                      onUpdateSettings({
                        ...settings,
                        gatewayPassword: e.target.value,
                      })
                    }
                    placeholder="رمز عبور برنامه"
                    className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 text-left focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-2">
                  انتخاب سیم‌کارت ارسال (برای گوشی‌های دو سیم‌کارت)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { val: undefined, label: 'پیش‌فرض گوشی' },
                      { val: 1, label: 'سیم‌کارت ۱' },
                      { val: 2, label: 'سیم‌کارت ۲' },
                    ] as { val: number | undefined; label: string }[]
                  ).map((opt) => (
                    <button
                      key={String(opt.val)}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, simNumber: opt.val })
                      }
                      className={`min-h-[40px] px-2 text-xs font-medium rounded-xl border transition-colors ${
                        settings.simNumber === opt.val
                          ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                          : 'border-[#2d2924] bg-[#13110f] text-stone-300 hover:border-[#3e3832]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div>
                <label className="block text-xs font-medium text-stone-300 mb-2">
                  نوع درخواست HTTP
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'GET', label: 'GET (مناسب MacroDroid)' },
                      { id: 'POST', label: 'POST JSON (مناسب Termux)' },
                    ] as { id: 'GET' | 'POST'; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings({ ...settings, gatewayMethod: opt.id })
                      }
                      className={`min-h-[44px] px-3 text-xs font-medium rounded-xl border transition-colors ${
                        settings.gatewayMethod === opt.id
                          ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                          : 'border-[#2d2924] bg-[#13110f] text-stone-300 hover:border-[#3e3832]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-300 mb-1.5">
                  کلید امنیتی / Authorization (اختیاری)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={settings.gatewayAuthHeader}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...settings,
                      gatewayAuthHeader: e.target.value,
                    })
                  }
                  placeholder="Bearer my-secret-token"
                  className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 focus:outline-none focus:border-orange-500 text-left"
                />
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1.5">
                حداقل مکث (ثانیه)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={settings.minDelaySec}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    minDelaySec: Math.max(1, Number(e.target.value)),
                  })
                }
                className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono tabular-nums text-stone-100 focus:outline-none focus:border-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1.5">
                حداکثر مکث (ثانیه)
              </label>
              <input
                type="number"
                min={1}
                max={120}
                value={settings.maxDelaySec}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    maxDelaySec: Math.max(
                      settings.minDelaySec,
                      Number(e.target.value)
                    ),
                  })
                }
                className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono tabular-nums text-stone-100 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          {/* Live Connection & Real SMS Test */}
          <div className="pt-2 border-t border-[#2c2722] space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                dir="ltr"
                value={testPhone}
                onChange={(e) => setTestPhone(e.target.value)}
                placeholder="شماره تست: 0912..."
                className="flex-1 min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 text-left focus:outline-none focus:border-orange-500"
              />
              <button
                type="button"
                disabled={isTesting}
                onClick={() => handleTestGateway(true)}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {isTesting ? 'در حال ارسال...' : 'ارسال ۱ پیامک تست واقعی'}
              </button>
            </div>

            <button
              type="button"
              disabled={isTesting}
              onClick={() => handleTestGateway(false)}
              className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors"
            >
              فقط تست اتصال سرور
            </button>
          </div>

          {testResult && (
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs space-y-2 ${
                testResult.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              <div className="flex items-start gap-2">
                {testResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{testResult.message}</span>
              </div>
              {testResult.isProxyAuthError && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block font-semibold text-orange-300 underline"
                >
                  باز کردن اپلیکیشن در تب مستقل مرورگر ↗
                </a>
              )}
            </div>
          )}
        </div>

        {/* General SIM Settings */}
        <div className="lg:col-span-6 bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#2c2722] pb-3">
            <Smartphone className="w-4 h-4 text-orange-400" />
            <h2 className="text-sm font-bold text-stone-100">
              تنظیمات اپ پیامک گوشی (گوگل مسجز)
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-300 mb-2">
              فرمت استانداردسازی شماره‌ها
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'local', label: 'داخلی (09123456789)' },
                  { id: 'international', label: 'بین‌المللی (+98912...)' },
                ] as { id: PhoneFormatPreference; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, phoneFormat: opt.id })
                  }
                  className={`min-h-[44px] px-3 text-xs font-medium rounded-xl border transition-colors ${
                    settings.phoneFormat === opt.id
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                      : 'border-[#2d2924] bg-[#13110f] text-stone-300 hover:border-[#3e3832]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-stone-300">
                تعداد شماره در هر دسته ارسال گروهی
              </label>
              <span className="text-xs font-bold text-orange-400 tabular-nums">
                {toPersianDigits(settings.batchSize)} شماره
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={30}
              step={5}
              value={settings.batchSize}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  batchSize: Number(e.target.value),
                })
              }
              className="w-full accent-orange-500"
            />
            <p className="mt-1 text-[11px] text-stone-400">
              پیشنهاد: ۱۰ تا ۲۰ شماره در هر دسته تا با یک بار زدن دکمه ارسال در گوگل مسجز، به کل دسته پیامک برود.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-300 mb-2">
              جداکننده شماره‌ها در لینک پیامک گوشی
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: ',', label: 'کاما ( , ) — استاندارد اندروید و آیفون' },
                  { id: ';', label: 'سمیکولن ( ; ) — برخی گوشی‌های قدیمی' },
                ] as { id: SmsSeparatorPreference; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, smsSeparator: opt.id })
                  }
                  className={`min-h-[44px] px-3 py-2 text-xs font-medium rounded-xl border transition-colors text-right ${
                    settings.smsSeparator === opt.id
                      ? 'border-orange-500/60 bg-orange-500/15 text-orange-300'
                      : 'border-[#2d2924] bg-[#13110f] text-stone-300 hover:border-[#3e3832]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Termux Android Setup Guide */}
      <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Terminal className="w-4 h-4 text-orange-400 shrink-0" />
            <div>
              <h2 className="text-sm font-bold text-stone-100">
                اسکریپت جایگزین با Termux (اختیاری برای کاربران فنی)
              </h2>
              <p className="text-xs text-stone-400 mt-0.5">
                اگر به جای MacroDroid از Termux و Termux:API استفاده می‌کنید، این دستور را روی گوشی اجرا و آدرس <code className="font-mono text-orange-300" dir="ltr">http://127.0.0.1:8080/send</code> را با متد POST وارد کنید.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyScript}
            className="min-h-[40px] px-4 text-xs font-medium text-orange-300 bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/30 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
          >
            {copiedScript ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedScript ? 'کپی شد' : 'کپی دستور'}
          </button>
        </div>

        <pre
          dir="ltr"
          className="p-4 bg-[#110f0d] border border-[#2d2924] text-stone-200 rounded-xl text-xs font-mono overflow-x-auto leading-relaxed"
        >
          {TERMUX_SCRIPT}
        </pre>
      </div>

      {/* Saved Templates Manager */}
      <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-stone-100">
          قالب‌های پیامک ذخیره‌شده ({toPersianDigits(templates.length)})
        </h2>
        {templates.length === 0 ? (
          <p className="text-xs text-stone-400">
            قالبی ذخیره نشده است. در صفحه ارسال پیامک می‌توانید متن‌های پرکاربرد خود را ذخیره کنید.
          </p>
        ) : (
          <div className="divide-y divide-[#2c2722]">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="py-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-stone-100">{tpl.title}</p>
                  <p className="mt-1 text-xs text-stone-400 leading-relaxed">
                    {tpl.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteTemplate(tpl.id)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl shrink-0"
                  aria-label="حذف قالب"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Android Install & APK Guide */}
      <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-stone-100">
                اپلیکیشن اندروید (Capacitor) و ساخت فایل APK
              </h2>
              <p className="mt-1 text-xs text-stone-400 leading-relaxed">
                ساختار بومی اندروید (<span className="font-mono text-stone-200" dir="ltr">com.khatresan.sms</span>) با دسترسی مستقیم به مخاطبین و ارسال خودکار آماده شده است. با انتقال پروژه به GitHub، فایل نصبی <span className="font-mono text-orange-400" dir="ltr">khatresan.apk</span> به صورت خودکار در بخش Actions / Releases ساخته و قابل دانلود می‌شود؛ یا همین حالا از مرورگر کروم روی گوشی نصب کنید.
              </p>
            </div>
          </div>
          <div className="sm:w-52 shrink-0">
            <PWAInstallButton />
          </div>
        </div>
      </div>

      {/* Graphical Exit Card */}
      <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5"
              aria-hidden="true"
            >
              <path d="M12 3v9" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
          </div>
          <div>
            <h2 className="text-sm font-bold text-stone-100">خروج از برنامه</h2>
            <p className="mt-1 text-xs text-stone-400 leading-relaxed">
              فهرست مخاطبین، قالب‌ها و تنظیمات خط شما قبل از خروج به‌طور خودکار ذخیره می‌ماند.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRequestExit}
          className="group min-h-[50px] px-4 py-2.5 rounded-2xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.98] text-stone-950 shadow-md shadow-orange-950/30 transition-all duration-150 flex items-center justify-between gap-4 shrink-0"
        >
          <span className="flex items-center gap-3">
            <span className="w-9 h-9 rounded-xl bg-stone-950/15 border border-stone-950/15 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </span>
            <span className="text-sm font-bold whitespace-nowrap">
              خروج از برنامه خط‌رسان
            </span>
          </span>
        </button>
      </div>
    </div>
  );
};
