import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Campaign } from '../types';
import { exportCampaignReportToCsv } from '../utils/fileImport';
import { toPersianDigits } from '../utils/phone';

interface ReportsViewProps {
  campaigns: Campaign[];
  onResumeCampaign: (campaign: Campaign, retryFailed: boolean) => void;
  onDeleteCampaign: (id: string) => void;
  onNavigateToCompose: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  campaigns,
  onResumeCampaign,
  onDeleteCampaign,
  onNavigateToCompose,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(
    campaigns[0]?.id || null
  );

  const modeLabel = (mode: Campaign['mode']) => {
    if (mode === 'batch_sim') return 'ارسال دسته‌ای با سیم‌کارت';
    if (mode === 'step_sim') return 'ارسال تک‌به‌تک شخصی‌سازی‌شده';
    return 'ارسال خودکار با پل گوشی';
  };

  const statusLabel = (status: string) => {
    if (status === 'sent') return 'ارسال شد';
    if (status === 'skipped') return 'رد شد';
    if (status === 'failed') return 'ناموفق';
    return 'در انتظار';
  };

  if (campaigns.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-stone-100">گزارش‌های ارسال</h1>
          <p className="mt-1 text-sm text-stone-400">
            تاریخچه تمام پیامک‌های ارسالی و وضعیت تحویل هر شماره در اینجا ذخیره می‌شود.
          </p>
        </div>

        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-8 text-center space-y-3">
          <div className="mx-auto w-11 h-11 rounded-xl bg-[#272420] flex items-center justify-center text-orange-400">
            <FileText className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-stone-100">
            هنوز گزارشی ثبت نشده است
          </p>
          <p className="text-xs text-stone-400 max-w-sm mx-auto">
            پس از آماده‌سازی اولین صف ارسال، وضعیت هر مخاطب و آمار پیامک‌ها در این بخش نمایش داده می‌شود.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onNavigateToCompose}
              className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors"
            >
              شروع اولین ارسال
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-100">گزارش‌های ارسال</h1>
        <p className="mt-1 text-sm text-stone-400">
          <span className="tabular-nums">{toPersianDigits(campaigns.length)}</span> کمپین ثبت‌شده در حافظه دستگاه
        </p>
      </div>

      <div className="space-y-4">
        {campaigns.map((campaign) => {
          const total = campaign.recipients.length;
          const sent = campaign.recipients.filter((r) => r.status === 'sent').length;
          const failed = campaign.recipients.filter((r) => r.status === 'failed').length;
          const pending = campaign.recipients.filter((r) => r.status === 'pending').length;
          const isExpanded = expandedId === campaign.id;

          return (
            <div
              key={campaign.id}
              className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl overflow-hidden"
            >
              <div className="p-4 sm:p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-stone-100 truncate">
                    {campaign.title}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-400">
                    <span>
                      {new Date(campaign.createdAt).toLocaleDateString('fa-IR')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{modeLabel(campaign.mode)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums text-emerald-400 font-medium">
                      {toPersianDigits(sent)} از {toPersianDigits(total)} ارسال‌شده
                    </span>
                    {failed > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-rose-400 font-medium">
                          {toPersianDigits(failed)} ناموفق
                        </span>
                      </>
                    )}
                    {pending > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums text-amber-300 font-medium">
                          {toPersianDigits(pending)} در انتظار
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {pending > 0 && (
                    <button
                      type="button"
                      onClick={() => onResumeCampaign(campaign, false)}
                      className="min-h-[40px] px-3.5 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5" />
                      ادامه ارسال
                    </button>
                  )}

                  {failed > 0 && (
                    <button
                      type="button"
                      onClick={() => onResumeCampaign(campaign, true)}
                      className="min-h-[40px] px-3.5 text-xs font-medium text-amber-300 bg-amber-500/15 border border-amber-500/30 hover:bg-amber-500/25 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      تلاش مجدد ناموفق‌ها
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => exportCampaignReportToCsv(campaign)}
                    className="min-h-[40px] px-3 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    خروجی CSV
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : campaign.id)
                    }
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:bg-white/5 hover:text-stone-100 rounded-xl transition-colors"
                    aria-label="مشاهده جزئیات"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteCampaign(campaign.id)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors"
                    aria-label="حذف گزارش"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isExpanded && (
                <div className="border-t border-[#2c2722] bg-[#13110f]">
                  <div className="px-4 py-3 border-b border-[#2c2722] text-xs text-stone-400">
                    <span className="font-medium text-stone-200">متن الگو: </span>
                    {campaign.messageTemplate}
                  </div>
                  <div className="divide-y divide-[#25211d] max-h-72 overflow-y-auto bg-[#181613]">
                    {campaign.recipients.map((r) => (
                      <div
                        key={r.contactId}
                        className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <span
                            className="font-mono font-medium text-stone-100 tabular-nums"
                            dir="ltr"
                          >
                            {r.phone}
                          </span>
                          {r.name && (
                            <span className="mr-2 text-stone-400">{r.name}</span>
                          )}
                          {r.errorMessage && (
                            <span className="mr-2 text-rose-400">
                              ({r.errorMessage})
                            </span>
                          )}
                        </div>
                        <span
                          className={`font-medium shrink-0 ${
                            r.status === 'sent'
                              ? 'text-emerald-400'
                              : r.status === 'failed'
                                ? 'text-rose-400'
                                : r.status === 'skipped'
                                  ? 'text-amber-300'
                                  : 'text-stone-400'
                          }`}
                        >
                          {statusLabel(r.status)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
