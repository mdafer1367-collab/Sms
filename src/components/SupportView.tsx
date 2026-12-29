import React, { useState } from 'react';
import {
  Check,
  Copy,
  Headset,
  MessageSquare,
  Phone,
  Smartphone,
  FileSpreadsheet,
  Wifi,
} from 'lucide-react';
import { toPersianDigits } from '../utils/phone';

const SUPPORT_PHONE = '09139557028';

export const SupportView: React.FC = () => {
  const [copiedPhone, setCopiedPhone] = useState(false);

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_PHONE);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-100">پشتیبانی برنامه</h1>
        <p className="mt-1 text-sm text-stone-400">
          ارتباط مستقیم با پشتیبانی خط‌رسان برای راهنمایی نصب، تنظیم پل گوشی و رفع اشکال
        </p>
      </div>

      {/* Main Support Contact Card */}
      <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-orange-500/15 border border-orange-500/30 text-orange-400 flex items-center justify-center shrink-0">
              <Headset className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-100">
                شماره تماس پشتیبانی مستقیم
              </h2>
              <p className="mt-1 text-xs text-stone-400 leading-relaxed">
                در صورت نیاز به راهنمایی برای اتصال سیم‌کارت، وارد کردن فایل اکسل یا رفع خطا می‌توانید تماس بگیرید یا پیامک بدهید.
              </p>
            </div>
          </div>

          <a
            href={`tel:${SUPPORT_PHONE}`}
            dir="ltr"
            className="text-2xl font-bold font-mono text-orange-400 tracking-wide tabular-nums hover:text-orange-300 transition-colors self-start sm:self-center"
          >
            {toPersianDigits(SUPPORT_PHONE)}
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#2c2722]">
          <a
            href={`tel:${SUPPORT_PHONE}`}
            className="flex-1 min-w-[160px] min-h-[48px] px-5 py-2.5 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Phone className="w-4 h-4" />
            تماس با پشتیبانی
          </a>

          <a
            href={`sms:${SUPPORT_PHONE}`}
            className="min-h-[48px] px-5 py-2.5 text-sm font-semibold text-orange-300 bg-orange-500/12 hover:bg-orange-500/20 border border-orange-500/30 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <MessageSquare className="w-4 h-4" />
            ارسال پیامک
          </a>

          <button
            type="button"
            onClick={handleCopyPhone}
            className="min-h-[48px] px-5 py-2.5 text-sm font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            {copiedPhone ? (
              <Check className="w-4 h-4 text-emerald-400" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            {copiedPhone ? 'کپی شد' : 'کپی شماره'}
          </button>
        </div>
      </div>

      {/* Quick Troubleshooting Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center">
            <Wifi className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-stone-100">اتصال ارسال خودکار</h3>
          <p className="text-xs text-stone-400 leading-relaxed">
            در برنامه SMS Gateway تیک Cloud Server را روشن کنید و نام کاربری و رمز را در بخش تنظیمات خط وارد نمایید.
          </p>
        </div>

        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center">
            <Smartphone className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-stone-100">انتخاب سیم‌کارت در گوشی دو سیم</h3>
          <p className="text-xs text-stone-400 leading-relaxed">
            در بخش تنظیمات خط می‌توانید سیم‌کارت ۱ یا سیم‌کارت ۲ را برای ارسال پیامک‌های انبوه مشخص کنید.
          </p>
        </div>

        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-2">
          <div className="w-9 h-9 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <h3 className="text-sm font-bold text-stone-100">ورود فایل اکسل و مخاطبین</h3>
          <p className="text-xs text-stone-400 leading-relaxed">
            فایل‌های اکسل، CSV، متنی و VCF دفترچه تلفن به‌صورت خودکار شماره‌های ایرانی را استاندارد و تکراری‌ها را حذف می‌کنند.
          </p>
        </div>
      </div>
    </div>
  );
};
