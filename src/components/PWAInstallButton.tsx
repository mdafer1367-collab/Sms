import React, { useState } from 'react';
import { Download, ExternalLink, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
}) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } =
    usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'min-h-[38px] px-2.5 py-1.5 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors'
            : 'w-full min-h-[44px] px-3 py-2 rounded-xl bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/40 text-orange-300 text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{compact ? 'نصب اپ' : 'نصب برنامه روی گوشی'}</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-title"
        >
          <div className="w-full max-w-sm bg-[#1c1a17] border border-[#2f2a24] rounded-3xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-orange-500/15 border border-orange-500/35 text-orange-400 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="pwa-install-title"
                    className="text-sm font-bold text-stone-100"
                  >
                    نصب خط‌رسان روی گوشی
                  </h3>
                  <p className="text-[11px] text-stone-400">
                    اجرا به‌صورت اپلیکیشن مستقل بدون نوار مرورگر
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-stone-100 rounded-xl hover:bg-white/5"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe ? (
              <div className="space-y-3 text-xs text-stone-300 leading-relaxed">
                <p>
                  مرورگر اجازه نصب مستقیم از داخل کادر پیش‌نمایش را نمی‌دهد. برای نصب اپلیکیشن روی گوشی اندروید یا دسترسی کامل به مخاطبین، ابتدا برنامه را در یک تب مستقل کروم باز کنید:
                </p>
                {typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[44px] px-4 py-2 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl inline-flex items-center justify-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" />
                    باز کردن در تب مستقل کروم
                  </a>
                )}
              </div>
            ) : isIOS ? (
              <ol className="space-y-2 text-xs text-stone-300 leading-relaxed list-decimal list-inside">
                <li>
                  در نوار پایین مرورگر سافاری دکمه <strong className="text-stone-100">Share</strong> (مربع با فلش رو به بالا) را بزنید.
                </li>
                <li>
                  گزینه <strong className="text-stone-100">Add to Home Screen</strong> را انتخاب و تایید کنید.
                </li>
              </ol>
            ) : (
              <div className="space-y-2.5 text-xs text-stone-300 leading-relaxed">
                <ol className="space-y-2 list-decimal list-inside">
                  <li>
                    منوی سه نقطه بالای مرورگر کروم را لمس کنید و گزینه{' '}
                    <strong className="text-stone-100">نصب برنامه / افزودن به صفحه اصلی</strong> را بزنید.
                  </li>
                  <li>
                    اگر در آدرس پیش‌نمایش پیام «نمی‌توان نصب کرد» دیدید، گزینه{' '}
                    <strong className="text-stone-100">ایجاد میانبر</strong> را بزنید یا برنامه را از نسخه منتشرشده (Publish) باز کنید.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/95 px-3.5 py-2 text-xs font-bold text-stone-950 shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>حالت آفلاین — اطلاعات ذخیره‌شده فعال است</span>
    </div>
  );
};
