import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Send,
  Settings,
  SkipForward,
  Smartphone,
  Users,
  Wifi,
  AlertCircle,
  AlertTriangle,
  BookUser,
  Info,
  Plus,
} from 'lucide-react';
import {
  Campaign,
  CampaignRecipient,
  Contact,
  GatewaySettings,
  RecipientDeliveryStatus,
  SendingMode,
  SmsTemplate,
} from '../types';
import { extractContactsFromRawText } from '../utils/fileImport';
import { dispatchGatewayRequest } from '../utils/gateway';
import {
  buildSmsUri,
  calculateSmsStats,
  renderMessageTemplate,
  toPersianDigits,
} from '../utils/phone';
import { pickDeviceContacts } from '../utils/phoneContacts';

interface ComposeViewProps {
  contacts: Contact[];
  templates: SmsTemplate[];
  settings: GatewaySettings;
  draftMessage: string;
  activeCampaign: Campaign | null;
  onDraftMessageChange: (text: string) => void;
  onAddContacts: (newContacts: Contact[]) => void;
  onSaveTemplate: (title: string, body: string) => void;
  onStartCampaign: (campaign: Campaign) => void;
  onUpdateCampaign: (campaign: Campaign) => void;
  onClearActiveCampaign: () => void;
  onNavigateToContacts: () => void;
  onNavigateToSettings: () => void;
}

export const ComposeView: React.FC<ComposeViewProps> = ({
  contacts,
  templates,
  settings,
  draftMessage,
  activeCampaign,
  onDraftMessageChange,
  onAddContacts,
  onSaveTemplate,
  onStartCampaign,
  onUpdateCampaign,
  onClearActiveCampaign,
  onNavigateToContacts,
  onNavigateToSettings,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const quickInputRef = useRef<HTMLTextAreaElement>(null);

  const [campaignTitle, setCampaignTitle] = useState('');
  const [sendingMode, setSendingMode] = useState<SendingMode>(() =>
    settings.gatewayUrl.trim() ? 'gateway_auto' : 'batch_sim'
  );
  const [showSaveTemplate, setShowSaveTemplate] = useState(false);
  const [newTemplateTitle, setNewTemplateTitle] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [quickPhoneInput, setQuickPhoneInput] = useState('');
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const [composeError, setComposeError] = useState<string | null>(null);
  const [isPickingDevice, setIsPickingDevice] = useState(false);
  const [devicePickNotice, setDevicePickNotice] = useState<{
    text: string;
    needsStandaloneTab?: boolean;
  } | null>(null);

  // Track which batches/steps were opened in native SMS app (awaiting final Send tap by user)
  const [openedBatches, setOpenedBatches] = useState<Record<number, boolean>>({});
  const [openedStepIds, setOpenedStepIds] = useState<Record<string, boolean>>({});

  // Step-by-step runner index
  const [stepIndex, setStepIndex] = useState(0);

  // Auto gateway runner state
  const [isAutoRunning, setIsAutoRunning] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const autoAbortRef = useRef(false);

  const validContacts = useMemo(
    () => contacts.filter((c) => c.isValid),
    [contacts]
  );

  const existingPhoneSet = useMemo(
    () => new Set(contacts.map((c) => c.phone)),
    [contacts]
  );

  const quickParsed = useMemo(() => {
    if (!quickPhoneInput.trim()) {
      return { contactsToAdd: [] as Contact[], duplicateCount: 0, invalidCount: 0 };
    }
    return extractContactsFromRawText(
      quickPhoneInput,
      'ثبت سریع',
      settings.phoneFormat,
      existingPhoneSet
    );
  }, [quickPhoneInput, settings.phoneFormat, existingPhoneSet]);

  const targetContacts = validContacts;
  const totalReadyCount =
    targetContacts.length + quickParsed.contactsToAdd.length;

  const smsStats = useMemo(
    () => calculateSmsStats(draftMessage),
    [draftMessage]
  );

  const hasPersonalizationVar = useMemo(
    () =>
      draftMessage.includes('{نام}') ||
      draftMessage.includes('{گروه}') ||
      draftMessage.includes('{شماره}'),
    [draftMessage]
  );

  const sampleContact = targetContacts[0] || {
    name: 'سارا محمدی',
    phone:
      settings.phoneFormat === 'international' ? '+989123456789' : '09123456789',
    group: 'مشتریان ویژه',
  };

  const previewText = useMemo(
    () => renderMessageTemplate(draftMessage, sampleContact),
    [draftMessage, sampleContact]
  );

  const insertVariable = (variable: string) => {
    const el = textareaRef.current;
    if (!el) {
      onDraftMessageChange(draftMessage + variable);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const next =
      draftMessage.slice(0, start) + variable + draftMessage.slice(end);
    onDraftMessageChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + variable.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleSaveTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateTitle.trim() || !draftMessage.trim()) return;
    onSaveTemplate(newTemplateTitle.trim(), draftMessage.trim());
    setNewTemplateTitle('');
    setShowSaveTemplate(false);
  };

  const handleQuickAddCommit = () => {
    setComposeError(null);
    setDevicePickNotice(null);
    if (!quickPhoneInput.trim()) return;
    if (quickParsed.contactsToAdd.length === 0) {
      setComposeError(
        quickParsed.duplicateCount > 0
          ? 'شماره واردشده قبلاً در لیست مخاطبین وجود دارد.'
          : 'شماره موبایل معتبری پیدا نشد. شماره را با ۰۹ وارد کنید.'
      );
      quickInputRef.current?.focus();
      return;
    }
    onAddContacts(quickParsed.contactsToAdd);
    setQuickPhoneInput('');
    setShowQuickAdd(false);
  };

  const handlePickFromDeviceContacts = async () => {
    setComposeError(null);
    setDevicePickNotice(null);
    setIsPickingDevice(true);

    const res = await pickDeviceContacts(settings.phoneFormat, existingPhoneSet);
    setIsPickingDevice(false);

    if (!res.ok) {
      setDevicePickNotice({
        text: res.error || 'امکان دسترسی به مخاطبین گوشی وجود نداشت.',
        needsStandaloneTab: res.needsStandaloneTab,
      });
      return;
    }

    if (res.cancelled) return;

    if (res.contactsToAdd.length > 0) {
      onAddContacts(res.contactsToAdd);
      setShowQuickAdd(false);
    } else if (res.duplicateCount > 0) {
      setDevicePickNotice({
        text: 'همه شماره‌های انتخاب‌شده قبلاً در لیست شما وجود داشتند.',
      });
    }
  };

  const handleCreateQueue = () => {
    setComposeError(null);

    let recipientsSource = targetContacts;

    if (quickPhoneInput.trim()) {
      if (quickParsed.contactsToAdd.length > 0) {
        onAddContacts(quickParsed.contactsToAdd);
        recipientsSource = [...quickParsed.contactsToAdd, ...targetContacts];
        setQuickPhoneInput('');
        setShowQuickAdd(false);
      } else if (targetContacts.length === 0) {
        setComposeError(
          'شماره موبایل معتبری پیدا نشد. شماره را به‌صورت ۰۹۱۲۳۴۵۶۷۸۹ وارد کنید.'
        );
        quickInputRef.current?.focus();
        return;
      }
    }

    if (recipientsSource.length === 0) {
      setComposeError(
        'ابتدا حداقل یک شماره موبایل وارد کنید یا فایل شماره‌ها را اضافه کنید.'
      );
      setShowQuickAdd(true);
      requestAnimationFrame(() => quickInputRef.current?.focus());
      return;
    }

    if (!draftMessage.trim()) {
      setComposeError('لطفاً متن پیامک را بنویسید.');
      textareaRef.current?.focus();
      return;
    }

    const effectiveMode: SendingMode =
      sendingMode === 'batch_sim' && hasPersonalizationVar
        ? 'step_sim'
        : sendingMode;

    const recipients: CampaignRecipient[] = recipientsSource.map((c) => ({
      contactId: c.id,
      name: c.name,
      phone: c.phone,
      group: c.group,
      renderedMessage: renderMessageTemplate(draftMessage, c),
      status: 'pending',
    }));

    const title =
      campaignTitle.trim() ||
      `ارسال ${new Date().toLocaleDateString('fa-IR')} (${toPersianDigits(recipients.length)} مخاطب)`;

    const campaign: Campaign = {
      id: `cmp_${Date.now()}`,
      title,
      messageTemplate: draftMessage,
      mode: effectiveMode,
      createdAt: new Date().toISOString(),
      recipients,
      smsPartsPerMessage: Math.max(1, smsStats.parts),
    };

    setStepIndex(0);
    setOpenedBatches({});
    setOpenedStepIds({});
    setIsAutoRunning(false);
    autoAbortRef.current = false;
    onStartCampaign(campaign);
  };

  const updateRecipientStatus = (
    idx: number,
    status: RecipientDeliveryStatus,
    errorMessage?: string
  ) => {
    if (!activeCampaign) return;
    const nextRecipients = activeCampaign.recipients.map((r, i) =>
      i === idx
        ? {
            ...r,
            status,
            errorMessage,
            updatedAt: new Date().toISOString(),
          }
        : r
    );
    const allDone = nextRecipients.every((r) => r.status !== 'pending');
    onUpdateCampaign({
      ...activeCampaign,
      recipients: nextRecipients,
      completedAt: allDone ? new Date().toISOString() : undefined,
    });
  };

  const updateBatchStatus = (
    startIdx: number,
    endIdx: number,
    status: RecipientDeliveryStatus
  ) => {
    if (!activeCampaign) return;
    const nextRecipients = activeCampaign.recipients.map((r, i) =>
      i >= startIdx && i < endIdx
        ? { ...r, status, updatedAt: new Date().toISOString() }
        : r
    );
    const allDone = nextRecipients.every((r) => r.status !== 'pending');
    onUpdateCampaign({
      ...activeCampaign,
      recipients: nextRecipients,
      completedAt: allDone ? new Date().toISOString() : undefined,
    });
  };

  const handleCopyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  useEffect(() => {
    if (activeCampaign && stepIndex >= activeCampaign.recipients.length) {
      setStepIndex(Math.max(0, activeCampaign.recipients.length - 1));
    }
  }, [activeCampaign, stepIndex]);

  useEffect(() => {
    return () => {
      autoAbortRef.current = true;
    };
  }, []);

  const runGatewayCampaign = async (campaignOverride?: Campaign) => {
    const campaignToRun = campaignOverride || activeCampaign;
    if (!campaignToRun || !settings.gatewayUrl.trim()) return;
    autoAbortRef.current = false;
    setIsAutoRunning(true);

    let workingCampaign = {
      ...campaignToRun,
      recipients: [...campaignToRun.recipients],
    };

    for (let i = 0; i < workingCampaign.recipients.length; i++) {
      if (autoAbortRef.current) break;
      const item = workingCampaign.recipients[i];
      if (item.status !== 'pending') continue;

      const result = await dispatchGatewayRequest(settings, {
        phone: item.phone,
        message: item.renderedMessage,
        name: item.name,
      });

      workingCampaign.recipients[i] = result.ok
        ? {
            ...item,
            status: 'sent',
            errorMessage: undefined,
            updatedAt: new Date().toISOString(),
          }
        : {
            ...item,
            status: 'failed',
            errorMessage: result.error || 'خطا در ارتباط با پل گوشی',
            updatedAt: new Date().toISOString(),
          };

      const allDone = workingCampaign.recipients.every(
        (r) => r.status !== 'pending'
      );
      workingCampaign = {
        ...workingCampaign,
        completedAt: allDone ? new Date().toISOString() : undefined,
      };
      onUpdateCampaign(workingCampaign);

      const hasMore = workingCampaign.recipients
        .slice(i + 1)
        .some((r) => r.status === 'pending');

      if (hasMore && !autoAbortRef.current) {
        const min = Math.max(1, settings.minDelaySec);
        const max = Math.max(min, settings.maxDelaySec);
        const delaySec = Math.floor(Math.random() * (max - min + 1)) + min;

        for (let s = delaySec; s > 0; s--) {
          if (autoAbortRef.current) break;
          setCountdownSec(s);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdownSec(null);
      }
    }

    setCountdownSec(null);
    setIsAutoRunning(false);
  };

  const pauseGatewayCampaign = () => {
    autoAbortRef.current = true;
    setIsAutoRunning(false);
    setCountdownSec(null);
  };

  // Active Sending View
  if (activeCampaign) {
    const total = activeCampaign.recipients.length;
    const sentCount = activeCampaign.recipients.filter(
      (r) => r.status === 'sent'
    ).length;
    const failedCount = activeCampaign.recipients.filter(
      (r) => r.status === 'failed'
    ).length;
    const skippedCount = activeCampaign.recipients.filter(
      (r) => r.status === 'skipped'
    ).length;
    const pendingCount = activeCampaign.recipients.filter(
      (r) => r.status === 'pending'
    ).length;
    const progressPct =
      total > 0 ? Math.round(((total - pendingCount) / total) * 100) : 0;

    const batchSize = Math.max(1, settings.batchSize);
    const batches: {
      index: number;
      start: number;
      end: number;
      items: CampaignRecipient[];
      allSent: boolean;
    }[] = [];

    for (let i = 0; i < total; i += batchSize) {
      const slice = activeCampaign.recipients.slice(i, i + batchSize);
      batches.push({
        index: batches.length + 1,
        start: i,
        end: Math.min(i + batchSize, total),
        items: slice,
        allSent: slice.every((r) => r.status === 'sent'),
      });
    }

    const currentRecipient = activeCampaign.recipients[stepIndex];

    return (
      <div className="space-y-6">
        {/* Campaign Header & Progress */}
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-bold text-stone-100">
                {activeCampaign.title}
              </h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-400">
                <span className="whitespace-nowrap">
                  {activeCampaign.mode === 'batch_sim'
                    ? 'ارسال دسته‌ای با اپ پیامک گوشی'
                    : activeCampaign.mode === 'step_sim'
                      ? 'ارسال تک‌به‌تک با اپ پیامک گوشی'
                      : 'ارسال خودکار با پل سیم‌کارت'}
                </span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span className="tabular-nums text-emerald-400 font-medium whitespace-nowrap">
                  {toPersianDigits(sentCount)} ارسال‌شده
                </span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span className="tabular-nums whitespace-nowrap">
                  {toPersianDigits(pendingCount)} باقی‌مانده
                </span>
                {failedCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-stone-600">·</span>
                    <span className="tabular-nums text-rose-400 font-medium whitespace-nowrap">
                      {toPersianDigits(failedCount)} ناموفق
                    </span>
                  </>
                )}
                {skippedCount > 0 && (
                  <>
                    <span aria-hidden="true" className="text-stone-600">·</span>
                    <span className="tabular-nums text-amber-300 whitespace-nowrap">
                      {toPersianDigits(skippedCount)} رد شده
                    </span>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                pauseGatewayCampaign();
                onClearActiveCampaign();
              }}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap self-start sm:self-auto"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              بازگشت به ویرایش متن
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="h-2.5 w-full bg-[#13110f] border border-[#2d2924] rounded-full overflow-hidden">
              <div
                className="h-full bg-orange-500 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-stone-400 tabular-nums">
              <span>پیشرفت: {toPersianDigits(progressPct)}٪</span>
              <span>
                {toPersianDigits(total - pendingCount)} از{' '}
                {toPersianDigits(total)} مخاطب
              </span>
            </div>
          </div>
        </div>

        {/* Browser Security Notice for sms: modes */}
        {(activeCampaign.mode === 'batch_sim' ||
          activeCampaign.mode === 'step_sim') && (
          <div className="bg-sky-500/10 border border-sky-500/30 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-sky-200 leading-relaxed">
              <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-sky-100">نکته مهم هنگام ارسال از مرورگر: </span>
                به دلیل محدودیت امنیتی اندروید و آیفون، مرورگر متن را داخل برنامه پیامک گوشی آماده می‌کند اما{' '}
                <strong className="text-sky-100">دکمه ارسال نهایی (پیامک)</strong> را باید خودتان داخل برنامه پیامک بزنید. اگر می‌خواهید ارسال{' '}
                <strong className="text-sky-100">کاملاً خودکار و بدون زدن دکمه ارسال</strong> انجام شود، از حالت «پل خودکار گوشی (MacroDroid)» استفاده کنید.
              </div>
            </div>
            <button
              type="button"
              onClick={onNavigateToSettings}
              className="min-h-[40px] px-3.5 py-1.5 text-xs font-semibold text-sky-200 bg-[#13110f] border border-sky-500/40 hover:bg-sky-500/15 rounded-xl whitespace-nowrap shrink-0"
            >
              راه‌اندازی ارسال خودکار
            </button>
          </div>
        )}

        {/* Mode 1: Batch SIM Launcher */}
        {activeCampaign.mode === 'batch_sim' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-100">
                دسته‌های آماده ارسال با سیم‌کارت گوشی (هر دسته{' '}
                {toPersianDigits(batchSize)} شماره)
              </h2>
              <button
                type="button"
                onClick={onNavigateToSettings}
                className="text-xs font-medium text-orange-400 hover:text-orange-300 whitespace-nowrap"
              >
                تغییر اندازه دسته
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {batches.map((batch) => {
                const phones = batch.items.map((i) => i.phone);
                const smsHref = buildSmsUri(
                  phones,
                  activeCampaign.messageTemplate,
                  settings.smsSeparator
                );
                const batchId = `batch_${batch.index}`;
                const wasOpened = Boolean(openedBatches[batch.index]);

                return (
                  <div
                    key={batch.index}
                    className={`bg-[#1c1a17] border rounded-2xl p-4 space-y-3 ${
                      batch.allSent
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-[#2d2924]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-stone-100">
                          دسته {toPersianDigits(batch.index)}
                        </p>
                        <p className="text-xs text-stone-400 tabular-nums">
                          شماره {toPersianDigits(batch.start + 1)} تا{' '}
                          {toPersianDigits(batch.end)} (
                          {toPersianDigits(batch.items.length)} مخاطب)
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium ${
                          batch.allSent
                            ? 'text-emerald-400'
                            : wasOpened
                              ? 'text-sky-300'
                              : 'text-amber-300'
                        }`}
                      >
                        {batch.allSent
                          ? 'ارسال تایید شد ✓'
                          : wasOpened
                            ? 'در پیامک باز شد (منتظر تایید)'
                            : 'آماده ارسال'}
                      </span>
                    </div>

                    <div
                      className="text-xs font-mono text-stone-300 bg-[#13110f] border border-[#2d2924] rounded-xl p-2.5 truncate tabular-nums"
                      dir="ltr"
                    >
                      {phones.join(' , ')}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={smsHref}
                        onClick={() =>
                          setOpenedBatches((prev) => ({
                            ...prev,
                            [batch.index]: true,
                          }))
                        }
                        className="flex-1 min-h-[44px] px-4 py-2 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap"
                      >
                        <Smartphone className="w-4 h-4" />
                        ۱. باز کردن در پیامک گوشی
                      </a>

                      {!batch.allSent && (
                        <button
                          type="button"
                          onClick={() =>
                            updateBatchStatus(batch.start, batch.end, 'sent')
                          }
                          className={`min-h-[44px] px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                            wasOpened
                              ? 'text-stone-950 bg-emerald-400 hover:bg-emerald-300'
                              : 'text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30'
                          }`}
                        >
                          ۲. ارسال نهایی را زدم ✓
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(phones.join('\n'), batchId)
                        }
                        className="min-h-[44px] px-3 py-2 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {copiedId === batchId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedId === batchId ? 'کپی شد' : 'کپی'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode 2: Step-by-Step Personalized SIM Queue */}
        {activeCampaign.mode === 'step_sim' && currentRecipient && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-5">
              <div className="flex items-center justify-between border-b border-[#25211d] pb-3">
                <div>
                  <span className="text-xs text-stone-400 tabular-nums">
                    مخاطب {toPersianDigits(stepIndex + 1)} از{' '}
                    {toPersianDigits(total)}
                  </span>
                  <h2 className="text-base font-bold text-stone-100 mt-0.5">
                    {currentRecipient.name || 'مخاطب بدون نام'}
                  </h2>
                </div>
                <div className="text-left">
                  <span
                    className="font-mono text-base font-semibold text-stone-100 tabular-nums block"
                    dir="ltr"
                  >
                    {currentRecipient.phone}
                  </span>
                  {openedStepIds[currentRecipient.contactId] &&
                    currentRecipient.status === 'pending' && (
                      <span className="text-[11px] font-medium text-sky-300">
                        در اپ پیامک باز شد — پس از ارسال تایید کنید
                      </span>
                    )}
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-stone-400 mb-2">
                  متن نهایی پیامک برای این مخاطب:
                </p>
                <div className="p-4 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 leading-relaxed whitespace-pre-wrap">
                  {currentRecipient.renderedMessage}
                </div>
              </div>

              {/* Explicit 2-step Thumb Controls */}
              <div className="space-y-2.5 pt-1">
                <a
                  href={buildSmsUri(
                    [currentRecipient.phone],
                    currentRecipient.renderedMessage,
                    settings.smsSeparator
                  )}
                  onClick={() =>
                    setOpenedStepIds((prev) => ({
                      ...prev,
                      [currentRecipient.contactId]: true,
                    }))
                  }
                  className="w-full min-h-[50px] px-5 py-3 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  <ExternalLink className="w-4 h-4" />
                  ۱. باز کردن در اپ پیامک گوشی (گوگل مسجز)
                </a>

                <button
                  type="button"
                  onClick={() => {
                    updateRecipientStatus(stepIndex, 'sent');
                    if (stepIndex < total - 1) {
                      setStepIndex((i) => i + 1);
                    }
                  }}
                  className={`w-full min-h-[48px] px-5 py-2.5 text-sm font-bold rounded-xl transition-colors flex items-center justify-center gap-2 ${
                    openedStepIds[currentRecipient.contactId]
                      ? 'text-stone-950 bg-emerald-400 hover:bg-emerald-300'
                      : 'text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  ۲. دکمه ارسال را در گوشی زدم — نفر بعدی
                </button>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    disabled={stepIndex === 0}
                    onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                    className="min-h-[44px] px-3 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] disabled:opacity-40 rounded-xl transition-colors"
                  >
                    مخاطب قبلی
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateRecipientStatus(stepIndex, 'skipped');
                      if (stepIndex < total - 1) setStepIndex((i) => i + 1);
                    }}
                    className="min-h-[44px] px-3 text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-500/30 hover:bg-amber-500/20 rounded-xl transition-colors inline-flex items-center justify-center gap-1"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    رد کردن این شماره
                  </button>
                </div>
              </div>
            </div>

            {/* Queue List */}
            <div className="lg:col-span-5 bg-[#1c1a17] border border-[#2d2924] rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#2d2924] bg-[#161412]">
                <h3 className="text-xs font-bold text-stone-200">لیست صف ارسال</h3>
              </div>
              <div className="divide-y divide-[#25211d] max-h-[380px] overflow-y-auto">
                {activeCampaign.recipients.map((r, i) => (
                  <button
                    key={r.contactId}
                    type="button"
                    onClick={() => setStepIndex(i)}
                    className={`w-full px-4 py-3 text-right flex items-center justify-between gap-2 transition-colors ${
                      i === stepIndex ? 'bg-orange-500/15' : 'hover:bg-[#23201c]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-100 truncate">
                        {r.name || 'بدون نام'}
                      </p>
                      <p
                        className="text-xs font-mono text-stone-400 tabular-nums"
                        dir="ltr"
                      >
                        {r.phone}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-medium shrink-0 ${
                        r.status === 'sent'
                          ? 'text-emerald-400'
                          : r.status === 'skipped'
                            ? 'text-amber-300'
                            : r.status === 'failed'
                              ? 'text-rose-400'
                              : 'text-stone-500'
                      }`}
                    >
                      {r.status === 'sent'
                        ? 'ارسال شد'
                        : r.status === 'skipped'
                          ? 'رد شد'
                          : r.status === 'failed'
                            ? 'ناموفق'
                            : 'در صف'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Mode 3: Auto Gateway Bridge Runner */}
        {activeCampaign.mode === 'gateway_auto' && (
          <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-5">
            {!settings.gatewayUrl.trim() ? (
              <div className="p-5 bg-amber-500/10 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-amber-200">
                      لینک پل سیم‌کارت (MacroDroid یا Termux) هنوز ثبت نشده است
                    </p>
                    <p className="mt-1 text-xs text-amber-200/80 leading-relaxed">
                      برای ارسال کاملاً خودکار از سیم‌کارت بدون نیاز به زدن دکمه ارسال در گوگل مسجز، کافی است برنامه رایگان MacroDroid را روی گوشی نصب کرده و لینک Webhook آن را در تنظیمات خط وارد کنید.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onNavigateToSettings}
                  className="min-h-[44px] px-4 py-2 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                >
                  <Settings className="w-4 h-4" />
                  تنظیم پل سیم‌کارت
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#25211d] pb-4">
                  <div>
                    <p className="text-sm font-bold text-stone-100">
                      ارسال خودکار به سیم‌کارت گوشی ({settings.gatewayMethod})
                    </p>
                    <p className="mt-1 text-xs text-stone-400">
                      <span className="font-mono" dir="ltr">
                        {settings.gatewayUrl}
                      </span>
                      <span className="mx-2 text-stone-600">·</span>
                      <span className="tabular-nums">
                        مکث ایمنی: {toPersianDigits(settings.minDelaySec)} تا{' '}
                        {toPersianDigits(settings.maxDelaySec)} ثانیه
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isAutoRunning ? (
                      <>
                        {pendingCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => runGatewayCampaign()}
                            className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                          >
                            <Play className="w-4 h-4" />
                            شروع ارسال خودکار ({toPersianDigits(pendingCount)})
                          </button>
                        ) : failedCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => {
                              const resetCampaign: Campaign = {
                                ...activeCampaign,
                                completedAt: undefined,
                                recipients: activeCampaign.recipients.map((r) =>
                                  r.status === 'failed'
                                    ? {
                                        ...r,
                                        status: 'pending',
                                        errorMessage: undefined,
                                      }
                                    : r
                                ),
                              };
                              onUpdateCampaign(resetCampaign);
                              runGatewayCampaign(resetCampaign);
                            }}
                            className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                          >
                            <RotateCcw className="w-4 h-4" />
                            تلاش مجدد برای ناموفق‌ها ({toPersianDigits(failedCount)})
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const resetCampaign: Campaign = {
                                ...activeCampaign,
                                completedAt: undefined,
                                recipients: activeCampaign.recipients.map((r) => ({
                                  ...r,
                                  status: 'pending',
                                  errorMessage: undefined,
                                })),
                              };
                              onUpdateCampaign(resetCampaign);
                              runGatewayCampaign(resetCampaign);
                            }}
                            className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                          >
                            <RotateCcw className="w-4 h-4" />
                            ارسال مجدد این لیست
                          </button>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={pauseGatewayCampaign}
                        className="min-h-[44px] px-5 py-2 text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <Pause className="w-4 h-4" />
                        توقف موقت
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onNavigateToSettings}
                      className="min-h-[44px] px-3.5 py-2 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      تغییر لینک پل
                    </button>
                  </div>
                </div>

                {countdownSec !== null && (
                  <div className="px-4 py-3 bg-orange-500/10 border border-orange-500/30 rounded-xl text-xs font-medium text-orange-300 tabular-nums">
                    در حال رعایت فاصله ایمنی برای جلوگیری از محدودیت اپراتور: ارسال پیامک بعدی تا{' '}
                    {toPersianDigits(countdownSec)} ثانیه دیگر...
                  </div>
                )}
              </>
            )}

            <div className="divide-y divide-[#25211d] max-h-[380px] overflow-y-auto border border-[#2d2924] bg-[#13110f] rounded-xl">
              {activeCampaign.recipients.map((r) => (
                <div
                  key={r.contactId}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span
                      className="font-mono font-semibold text-stone-100 tabular-nums"
                      dir="ltr"
                    >
                      {r.phone}
                    </span>
                    {r.name && (
                      <span className="mr-2 text-stone-400">{r.name}</span>
                    )}
                    {r.errorMessage && (
                      <p className="mt-0.5 text-rose-400">{r.errorMessage}</p>
                    )}
                  </div>
                  <span
                    className={`font-medium shrink-0 ${
                      r.status === 'sent'
                        ? 'text-emerald-400'
                        : r.status === 'failed'
                          ? 'text-rose-400'
                          : 'text-stone-500'
                    }`}
                  >
                    {r.status === 'sent'
                      ? 'ارسال شد'
                      : r.status === 'failed'
                        ? 'خطا در ارسال'
                        : 'در صف'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Composer Workspace (Default State)
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-100">
          ارسال پیامک انبوه از خط گوشی
        </h1>
        <p className="mt-1 text-sm text-stone-400">
          متن پیام را بنویسید و مستقیم از طریق سیم‌کارت گوشی به شماره‌های معتبر ارسال کنید.
        </p>
      </div>

      {(validContacts.length === 0 || showQuickAdd) ? (
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-stone-100">
                {validContacts.length === 0
                  ? 'افزودن شماره گیرنده'
                  : 'افزودن سریع شماره جدید به لیست'}
              </p>
              <p className="mt-0.5 text-xs text-stone-400">
                شماره را مستقیم بنویسید یا چند شماره را در خط‌های جداگانه بچسبانید.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                disabled={isPickingDevice}
                onClick={handlePickFromDeviceContacts}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <BookUser className="w-3.5 h-3.5" />
                {isPickingDevice ? 'در حال باز کردن...' : 'مخاطبین داخل گوشی'}
              </button>
              <button
                type="button"
                onClick={onNavigateToContacts}
                className="min-h-[40px] px-3.5 py-1.5 text-xs font-medium text-orange-300 bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5" />
                فایل اکسل / مخاطبین
              </button>
              {validContacts.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowQuickAdd(false)}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-stone-400 hover:text-stone-100 rounded-xl"
                >
                  بستن
                </button>
              )}
            </div>
          </div>

          {devicePickNotice && (
            <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 space-y-2">
              <p className="leading-relaxed">{devicePickNotice.text}</p>
              <div className="flex flex-wrap items-center gap-2">
                {devicePickNotice.needsStandaloneTab &&
                  typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] px-3 py-1.5 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-lg inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      باز کردن در تب مستقل کروم
                    </a>
                  )}
                <button
                  type="button"
                  onClick={onNavigateToContacts}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold text-amber-200 bg-[#13110f] border border-amber-500/30 hover:bg-amber-500/15 rounded-lg"
                >
                  ورود از فایل .vcf یا اکسل
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <textarea
              ref={quickInputRef}
              rows={2}
              dir="ltr"
              value={quickPhoneInput}
              onChange={(e) => {
                setQuickPhoneInput(e.target.value);
                if (composeError) setComposeError(null);
              }}
              placeholder="09123456789&#10;09351234567"
              className="flex-1 p-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 placeholder:text-stone-600 text-left focus:outline-none focus:border-orange-500"
            />
            <button
              type="button"
              onClick={handleQuickAddCommit}
              className="min-h-[44px] px-5 py-2.5 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              افزودن شماره
              {quickParsed.contactsToAdd.length > 0 &&
                ` (${toPersianDigits(quickParsed.contactsToAdd.length)})`}
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-stone-400">
            <strong className="text-stone-100 tabular-nums">
              {toPersianDigits(validContacts.length)} شماره معتبر
            </strong>{' '}
            آماده ارسال است
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPickingDevice}
              onClick={handlePickFromDeviceContacts}
              className="min-h-[38px] px-3 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <BookUser className="w-3.5 h-3.5" />
              مخاطبین گوشی
            </button>
            <button
              type="button"
              onClick={() => {
                setShowQuickAdd(true);
                requestAnimationFrame(() => quickInputRef.current?.focus());
              }}
              className="min-h-[38px] px-3 text-xs font-medium text-orange-300 bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              افزودن شماره
            </button>
            <button
              type="button"
              onClick={onNavigateToContacts}
              className="min-h-[38px] px-3 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors whitespace-nowrap"
            >
              مدیریت مخاطبین
            </button>
          </div>
          {devicePickNotice && (
            <div className="w-full p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>{devicePickNotice.text}</span>
              {devicePickNotice.needsStandaloneTab &&
                typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-orange-400 underline whitespace-nowrap"
                  >
                    باز کردن در تب مستقل کروم ↗
                  </a>
                )}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Composer Column */}
        <div className="lg:col-span-7 bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-5">
          <div>
            <label className="block text-xs font-medium text-stone-300 mb-1.5">
              عنوان کمپین (برای گزارش‌ها)
            </label>
            <input
              type="text"
              value={campaignTitle}
              onChange={(e) => setCampaignTitle(e.target.value)}
              placeholder="مثلاً: اطلاع‌رسانی تخفیف زمستانه"
              className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 placeholder:text-stone-600 focus:outline-none focus:border-orange-500"
            />
          </div>

          {templates.length > 0 && (
            <div>
              <span className="block text-xs font-medium text-stone-300 mb-2">
                قالب‌های آماده پیامک:
              </span>
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onDraftMessageChange(tpl.body)}
                    className="min-h-[38px] px-3 text-xs font-medium text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {tpl.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-xs font-medium text-stone-300">
                متن پیامک
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-stone-400">درج متغیر:</span>
                {['{نام}', '{گروه}', '{شماره}'].map((token) => (
                  <button
                    key={token}
                    type="button"
                    onClick={() => insertVariable(token)}
                    className="min-h-[32px] px-2.5 text-xs font-medium text-orange-300 bg-orange-500/15 hover:bg-orange-500/25 border border-orange-500/35 rounded-lg transition-colors whitespace-nowrap"
                  >
                    + {token}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              ref={textareaRef}
              rows={5}
              value={draftMessage}
              onChange={(e) => onDraftMessageChange(e.target.value)}
              placeholder="متن پیامک خود را اینجا بنویسید..."
              className="w-full p-3.5 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 placeholder:text-stone-600 leading-relaxed focus:outline-none focus:border-orange-500"
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-stone-400">
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span>{toPersianDigits(smsStats.length)} کاراکتر</span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span className="font-semibold text-stone-100">
                  {toPersianDigits(smsStats.parts)} صفحه پیامک
                </span>
                <span aria-hidden="true" className="text-stone-600">·</span>
                <span>
                  {smsStats.encoding === 'UCS-2'
                    ? 'فارسی (۷۰ کاراکتر)'
                    : 'لاتین (۱۶۰ کاراکتر)'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowSaveTemplate(!showSaveTemplate)}
                className="min-h-[36px] px-2.5 text-xs font-medium text-stone-400 hover:text-stone-100 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                ذخیره به عنوان قالب
              </button>
            </div>

            {showSaveTemplate && (
              <form
                onSubmit={handleSaveTemplateSubmit}
                className="mt-3 p-3 bg-[#13110f] border border-[#2d2924] rounded-xl flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newTemplateTitle}
                  onChange={(e) => setNewTemplateTitle(e.target.value)}
                  placeholder="نام قالب (مثلاً: پیگیری سفارش)"
                  required
                  className="flex-1 min-h-[40px] px-3 bg-[#1c1a17] border border-[#2d2924] rounded-lg text-xs text-stone-100 placeholder:text-stone-600 focus:outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-lg whitespace-nowrap"
                >
                  ذخیره
                </button>
              </form>
            )}
          </div>

          {/* Sending Mode Selector */}
          <div className="space-y-2.5 pt-2 border-t border-[#25211d]">
            <span className="block text-xs font-medium text-stone-300">
              روش ارسال از خط گوشی:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => setSendingMode('batch_sim')}
                className={`p-3 text-right rounded-xl border transition-colors ${
                  sendingMode === 'batch_sim'
                    ? 'border-orange-500/70 bg-orange-500/15 text-orange-300'
                    : 'border-[#2d2924] bg-[#13110f] hover:border-stone-600 text-stone-300'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Layers className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>دسته‌ای در اپ پیامک</span>
                </div>
                <p className="mt-1 text-[11px] text-stone-400 leading-relaxed">
                  {toPersianDigits(settings.batchSize)} شماره را در پیامک گوشی باز می‌کند
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSendingMode('step_sim')}
                className={`p-3 text-right rounded-xl border transition-colors ${
                  sendingMode === 'step_sim'
                    ? 'border-orange-500/70 bg-orange-500/15 text-orange-300'
                    : 'border-[#2d2924] bg-[#13110f] hover:border-stone-600 text-stone-300'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Smartphone className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>تک‌به‌تک سریع</span>
                </div>
                <p className="mt-1 text-[11px] text-stone-400 leading-relaxed">
                  مناسب نام‌دار کردن متن با {'{نام}'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSendingMode('gateway_auto')}
                className={`p-3 text-right rounded-xl border transition-colors ${
                  sendingMode === 'gateway_auto'
                    ? 'border-orange-500/70 bg-orange-500/15 text-orange-300'
                    : 'border-[#2d2924] bg-[#13110f] hover:border-stone-600 text-stone-300'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <Wifi className="w-4 h-4 text-orange-400 shrink-0" />
                  <span>ارسال خودکار (پل گوشی)</span>
                </div>
                <p className="mt-1 text-[11px] text-stone-400 leading-relaxed">
                  ارسال نهایی خودکار بدون زدن دکمه
                </p>
              </button>
            </div>

            {sendingMode === 'batch_sim' && hasPersonalizationVar && (
              <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
                چون در متن از متغیر {'{نام}'} استفاده کرده‌اید، برنامه برای حفظ نام هر مخاطب به صورت خودکار حالت «تک‌به‌تک سریع» را اجرا می‌کند.
              </p>
            )}
          </div>
        </div>

        {/* Preview & Launch Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-100">
                پیش‌نمایش در گوشی گیرنده
              </h2>
              <span className="text-xs text-stone-400">
                {sampleContact.name || 'نمونه مخاطب'}
              </span>
            </div>

            <div className="bg-[#13110f] border border-[#25211d] rounded-2xl p-4 space-y-2">
              <div className="text-center text-[11px] text-stone-500">
                پیامک از خط شخصی شما
              </div>
              <div className="bg-[#23201c] border border-[#2d2924] rounded-2xl rounded-tr-sm p-3.5 text-sm text-stone-100 leading-relaxed whitespace-pre-wrap">
                {previewText || 'پیش‌نمایش متن پیامک در اینجا نمایش داده می‌شود...'}
              </div>
            </div>

            <div className="pt-2 border-t border-[#25211d] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-400">تعداد مخاطبین انتخاب‌شده:</span>
                <span className="font-bold text-stone-100 tabular-nums">
                  {toPersianDigits(totalReadyCount)} شماره
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-400">مجموع پیامک مصرفی از سیم‌کارت:</span>
                <span className="font-bold text-stone-100 tabular-nums">
                  {toPersianDigits(
                    totalReadyCount * Math.max(1, smsStats.parts)
                  )}{' '}
                  پیامک
                </span>
              </div>
            </div>

            {composeError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2 text-xs text-rose-300 leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{composeError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleCreateQueue}
              className="w-full min-h-[50px] px-5 py-3 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20"
            >
              <Send className="w-4 h-4" />
              آماده‌سازی و شروع ارسال ({toPersianDigits(totalReadyCount)} شماره)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
