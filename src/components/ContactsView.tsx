import React, { useMemo, useRef, useState } from 'react';
import {
  BookUser,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileUp,
  ListPlus,
  Plus,
  Search,
  Send,
  Trash2,
  UserPlus,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  Contact,
  ParsedSpreadsheet,
  PhoneFormatPreference,
} from '../types';
import {
  buildContactsFromParsed,
  exportContactsToCsv,
  extractContactsFromRawText,
  parseUploadedFile,
} from '../utils/fileImport';
import { normalizePhoneNumber, toPersianDigits } from '../utils/phone';
import { pickDeviceContacts } from '../utils/phoneContacts';

interface ContactsViewProps {
  contacts: Contact[];
  phoneFormat: PhoneFormatPreference;
  onAddContacts: (newContacts: Contact[]) => void;
  onDeleteContact: (id: string) => void;
  onDeleteInvalid: () => void;
  onClearAll: () => void;
  onSendToGroup: (group: string) => void;
}

type ImportMode = 'none' | 'paste' | 'single';

export const ContactsView: React.FC<ContactsViewProps> = ({
  contacts,
  phoneFormat,
  onAddContacts,
  onDeleteContact,
  onDeleteInvalid,
  onClearAll,
  onSendToGroup,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [isPickingDevice, setIsPickingDevice] = useState(false);
  const [devicePickNeedsTab, setDevicePickNeedsTab] = useState(false);
  const [devicePickShowVcfHint, setDevicePickShowVcfHint] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Parsed spreadsheet waiting for column mapping confirmation
  const [pendingParse, setPendingParse] = useState<ParsedSpreadsheet | null>(null);
  const [phoneCol, setPhoneCol] = useState(0);
  const [nameCol, setNameCol] = useState(-1);
  const [groupCol, setGroupCol] = useState(-1);
  const [defaultGroup, setDefaultGroup] = useState('لیست واردشده');

  // Paste & Single add
  const [importMode, setImportMode] = useState<ImportMode>('none');
  const [pasteText, setPasteText] = useState('');
  const [pasteGroup, setPasteGroup] = useState('ثبت سریع');
  const [singleName, setSingleName] = useState('');
  const [singlePhone, setSinglePhone] = useState('');
  const [singleGroup, setSingleGroup] = useState('مشتریان');

  // Filtering & search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');
  const [validityFilter, setValidityFilter] = useState<'all' | 'valid' | 'invalid'>('all');

  const existingPhoneSet = useMemo(
    () => new Set(contacts.map((c) => c.phone)),
    [contacts]
  );

  const groups = useMemo(() => {
    const map = new Map<string, number>();
    contacts.forEach((c) => {
      map.set(c.group, (map.get(c.group) || 0) + 1);
    });
    return Array.from(map.entries()).map(([name, count]) => ({ name, count }));
  }, [contacts]);

  const validCount = useMemo(
    () => contacts.filter((c) => c.isValid).length,
    [contacts]
  );
  const invalidCount = contacts.length - validCount;

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (selectedGroupFilter !== 'all' && c.group !== selectedGroupFilter) {
        return false;
      }
      if (validityFilter === 'valid' && !c.isValid) return false;
      if (validityFilter === 'invalid' && c.isValid) return false;
      if (q) {
        return (
          c.phone.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.group.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [contacts, searchQuery, selectedGroupFilter, validityFilter]);

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    setParseError(null);
    setImportFeedback(null);
    setIsParsing(true);

    try {
      const parsed = await parseUploadedFile(file);
      if (parsed.rows.length === 0) {
        setParseError('فایل انتخاب‌شده خالی است یا ردیف قابل خواندنی ندارد.');
        return;
      }

      const baseGroupName =
        file.name.replace(/\.(xlsx|xls|csv|txt|vcf)$/i, '').trim() || 'فایل واردشده';

      // If single-column TXT/CSV with only phone numbers, auto-import directly or show quick preview
      setPendingParse(parsed);
      setPhoneCol(parsed.suggestedPhoneCol);
      setNameCol(parsed.suggestedNameCol);
      setGroupCol(parsed.suggestedGroupCol);
      setDefaultGroup(baseGroupName);
    } catch {
      setParseError(
        'خطا در خواندن فایل. مطمئن شوید فایل از نوع Excel (.xlsx/.xls)، CSV، TXT یا VCF معتبر است.'
      );
    } finally {
      setIsParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmFileImport = () => {
    if (!pendingParse) return;
    const result = buildContactsFromParsed(pendingParse, {
      phoneCol,
      nameCol,
      groupCol,
      defaultGroup: defaultGroup.trim() || 'فایل واردشده',
      phoneFormat,
      existingPhones: existingPhoneSet,
    });

    onAddContacts(result.contactsToAdd);
    setPendingParse(null);

    const addedValid = result.contactsToAdd.filter((c) => c.isValid).length;
    setImportFeedback(
      `${toPersianDigits(result.contactsToAdd.length)} شماره اضافه شد (${toPersianDigits(addedValid)} معتبر) · ${toPersianDigits(result.duplicateCount)} تکراری حذف شد${result.invalidCount > 0 ? ` · ${toPersianDigits(result.invalidCount)} شماره نیازمند بررسی` : ''}`
    );
  };

  const handlePasteImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    setParseError(null);

    const result = extractContactsFromRawText(
      pasteText,
      pasteGroup.trim() || 'ثبت سریع',
      phoneFormat,
      existingPhoneSet
    );

    if (result.contactsToAdd.length === 0 && result.duplicateCount === 0) {
      setParseError('شماره موبایل معتبری در متن واردشده پیدا نشد.');
      return;
    }

    onAddContacts(result.contactsToAdd);
    setPasteText('');
    setImportMode('none');
    setImportFeedback(
      `${toPersianDigits(result.contactsToAdd.length)} شماره از متن استخراج شد · ${toPersianDigits(result.duplicateCount)} تکراری حذف شد`
    );
  };

  const handleSingleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    setParseError(null);
    const norm = normalizePhoneNumber(singlePhone, phoneFormat);
    if (!norm.isValid) {
      setParseError('شماره موبایل واردشده معتبر نیست (مثال: 09123456789).');
      return;
    }
    if (existingPhoneSet.has(norm.normalized)) {
      setParseError('این شماره قبلاً در لیست مخاطبین وجود دارد.');
      return;
    }

    const newContact: Contact = {
      id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      name: singleName.trim(),
      phone: norm.normalized,
      rawPhone: singlePhone.trim(),
      group: singleGroup.trim() || 'مشتریان',
      carrier: norm.carrier,
      isValid: true,
      addedAt: new Date().toISOString(),
    };

    onAddContacts([newContact]);
    setSingleName('');
    setSinglePhone('');
    setImportMode('none');
    setImportFeedback(`شماره ${norm.normalized} با موفقیت اضافه شد.`);
  };

  const handlePickFromDeviceContacts = async () => {
    setParseError(null);
    setImportFeedback(null);
    setDevicePickNeedsTab(false);
    setDevicePickShowVcfHint(false);
    setIsPickingDevice(true);

    const res = await pickDeviceContacts(phoneFormat, existingPhoneSet);
    setIsPickingDevice(false);

    if (!res.ok) {
      setParseError(res.error || 'امکان دسترسی به مخاطبین گوشی وجود نداشت.');
      setDevicePickNeedsTab(Boolean(res.needsStandaloneTab));
      setDevicePickShowVcfHint(
        Boolean(res.needsStandaloneTab || res.unsupportedBrowser)
      );
      return;
    }

    if (res.cancelled) return;

    if (res.contactsToAdd.length === 0) {
      setImportFeedback(
        res.duplicateCount > 0
          ? `همه شماره‌های انتخاب‌شده (${toPersianDigits(res.duplicateCount)} شماره) قبلاً در لیست وجود داشتند.`
          : 'شماره‌ای از مخاطبین گوشی انتخاب نشد.'
      );
      return;
    }

    onAddContacts(res.contactsToAdd);
    const addedValid = res.contactsToAdd.filter((c) => c.isValid).length;
    setImportFeedback(
      `${toPersianDigits(res.contactsToAdd.length)} شماره از مخاطبین گوشی اضافه شد (${toPersianDigits(addedValid)} معتبر)${res.duplicateCount > 0 ? ` · ${toPersianDigits(res.duplicateCount)} تکراری حذف شد` : ''}`
    );
  };

  const handleDownloadSampleCsv = () => {
    const sample =
      '\uFEFFنام,شماره موبایل,گروه\nسارا محمدی,09123456789,مشتریان ویژه\nامیر حسینی,09351234567,سفارش جدید\nرضا کریمی,09198765432,مشتریان ویژه\n';
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-numbers.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Page Header & Primary Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-stone-100">
            مدیریت مخاطبین و ورود فایل
          </h1>
          <p className="mt-1 text-sm text-stone-400">
            <span className="tabular-nums">{toPersianDigits(contacts.length)}</span> کل شماره‌ها
            <span className="mx-2 text-stone-600">·</span>
            <span className="tabular-nums text-emerald-400 font-medium">
              {toPersianDigits(validCount)} معتبر
            </span>
            {invalidCount > 0 && (
              <>
                <span className="mx-2 text-stone-600">·</span>
                <span className="tabular-nums text-rose-400 font-medium">
                  {toPersianDigits(invalidCount)} نامعتبر
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isPickingDevice}
            onClick={handlePickFromDeviceContacts}
            className="min-h-[44px] px-4 py-2 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <BookUser className="w-4 h-4" />
            {isPickingDevice ? 'در حال باز کردن مخاطبین...' : 'انتخاب از مخاطبین گوشی'}
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-orange-300 bg-orange-500/15 border border-orange-500/30 rounded-xl hover:bg-orange-500/25 transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <FileUp className="w-4 h-4" />
            انتخاب فایل شماره
          </button>

          <button
            type="button"
            onClick={() =>
              setImportMode(importMode === 'paste' ? 'none' : 'paste')
            }
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-200 bg-[#1c1a17] border border-[#2d2924] rounded-xl hover:bg-[#272420] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <ListPlus className="w-4 h-4 text-stone-400" />
            چسباندن لیست
          </button>

          <button
            type="button"
            onClick={() =>
              setImportMode(importMode === 'single' ? 'none' : 'single')
            }
            className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-200 bg-[#1c1a17] border border-[#2d2924] rounded-xl hover:bg-[#272420] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4 text-stone-400" />
            افزودن تکی
          </button>
        </div>
      </div>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.txt,.vcf"
        className="hidden"
        onChange={(e) => handleFilesSelected(e.target.files)}
      />

      {/* Feedback & Errors */}
      {importFeedback && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-sm text-emerald-300">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{importFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center text-emerald-300 hover:bg-emerald-500/20 rounded-lg"
            aria-label="بستن پیام"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {parseError && (
        <div className="px-4 py-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl text-sm text-rose-300 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{parseError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setParseError(null);
                setDevicePickNeedsTab(false);
                setDevicePickShowVcfHint(false);
              }}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-rose-300 hover:bg-rose-500/20 rounded-lg shrink-0"
              aria-label="بستن خطا"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {(devicePickNeedsTab || devicePickShowVcfHint) && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {devicePickNeedsTab && typeof window !== 'undefined' && (
                <a
                  href={window.location.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-2 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  باز کردن در تب مستقل کروم
                </a>
              )}
              {devicePickShowVcfHint && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-stone-200 bg-[#1c1a17] border border-[#2d2924] hover:bg-[#272420] rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  یا انتخاب فایل مخاطبین (.vcf)
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Drag & Drop File Dropzone */}
      {!pendingParse && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`rounded-2xl border-2 border-dashed p-6 transition-colors text-center ${
            isDragging
              ? 'border-orange-500 bg-orange-500/10'
              : 'border-[#332e28] bg-[#1c1a17] hover:border-[#443d35]'
          }`}
        >
          <div className="mx-auto w-11 h-11 rounded-xl bg-orange-500/15 flex items-center justify-center text-orange-400 mb-3">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-stone-100">
            {isParsing
              ? 'در حال خواندن و استانداردسازی شماره‌ها...'
              : 'فایل شماره‌ها را اینجا رها کنید یا از گوشی انتخاب کنید'}
          </p>
          <p className="mt-1.5 text-xs text-stone-400">
            پشتیبانی کامل از فایل‌های Excel (.xlsx, .xls) · CSV · TXT · مخاطبین گوشی (.vcf)
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={isPickingDevice}
              onClick={handlePickFromDeviceContacts}
              className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center gap-2 whitespace-nowrap"
            >
              <BookUser className="w-4 h-4" />
              دسترسی به مخاطبین داخل گوشی
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isParsing}
              className="min-h-[44px] px-5 py-2 text-sm font-medium text-orange-300 bg-orange-500/15 border border-orange-500/30 rounded-xl hover:bg-orange-500/25 transition-colors whitespace-nowrap"
            >
              انتخاب فایل از حافظه گوشی
            </button>
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="min-h-[44px] px-4 py-2 text-xs font-medium text-stone-400 hover:text-stone-100 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              دانلود فایل نمونه CSV
            </button>
          </div>
        </div>
      )}

      {/* Column Mapping Review Drawer/Panel for Uploaded Spreadsheet */}
      {pendingParse && (
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-[#2c2722] pb-4">
            <div>
              <h2 className="text-base font-bold text-stone-100">
                تطبیق ستون‌های فایل: {pendingParse.fileName}
              </h2>
              <p className="mt-1 text-xs text-stone-400">
                <span className="tabular-nums">{toPersianDigits(pendingParse.rows.length)}</span> ردیف شناسایی شد
                <span className="mx-2 text-stone-600">·</span>
                <span>اعداد فارسی و پیش‌شماره +98 خودکار اصلاح می‌شوند</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPendingParse(null)}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-stone-100 rounded-lg hover:bg-white/5"
              aria-label="لغو ورود فایل"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1.5">
                ستون شماره موبایل (الزامی)
              </label>
              <select
                value={phoneCol}
                onChange={(e) => setPhoneCol(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
              >
                {pendingParse.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1.5">
                ستون نام مخاطب (اختیاری)
              </label>
              <select
                value={nameCol}
                onChange={(e) => setNameCol(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
              >
                <option value={-1}>بدون ستون نام</option>
                {pendingParse.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1.5">
                ستون گروه (اختیاری)
              </label>
              <select
                value={groupCol}
                onChange={(e) => setGroupCol(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
              >
                <option value={-1}>استفاده از نام گروه پیش‌فرض</option>
                {pendingParse.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-300 mb-1.5">
                نام گروه پیش‌فرض
              </label>
              <input
                type="text"
                value={defaultGroup}
                onChange={(e) => setDefaultGroup(e.target.value)}
                placeholder="مثلاً: مشتریان بهار"
                className="w-full min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
              />
            </div>
          </div>

          {/* Live 4-Row Preview */}
          <div className="overflow-x-auto border border-[#2d2924] rounded-xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#13110f] text-stone-400 border-b border-[#2d2924]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">نام</th>
                  <th className="py-2.5 px-3 font-medium">شماره خام</th>
                  <th className="py-2.5 px-3 font-medium">شماره استاندارد</th>
                  <th className="py-2.5 px-3 font-medium">وضعیت</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#25211d]">
                {pendingParse.rows.slice(0, 4).map((row, idx) => {
                  const raw = row[phoneCol] || '';
                  const norm = normalizePhoneNumber(raw, phoneFormat);
                  const nm = nameCol >= 0 ? row[nameCol] || '—' : '—';
                  return (
                    <tr key={idx}>
                      <td className="py-2.5 px-3 text-stone-300">{nm}</td>
                      <td className="py-2.5 px-3 font-mono text-stone-400 tabular-nums" dir="ltr">
                        {raw || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-medium text-stone-100 tabular-nums" dir="ltr">
                        {norm.normalized || '—'}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={
                            norm.isValid
                              ? 'text-emerald-400 font-medium'
                              : 'text-rose-400 font-medium'
                          }
                        >
                          {norm.isValid ? `معتبر · ${norm.carrier}` : 'نامعتبر'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setPendingParse(null)}
              className="min-h-[44px] px-4 py-2 text-sm font-medium text-stone-400 hover:text-stone-100 rounded-xl"
            >
              انصراف
            </button>
            <button
              type="button"
              onClick={handleConfirmFileImport}
              className="min-h-[44px] px-6 py-2 text-sm font-bold text-stone-950 bg-orange-500 rounded-xl hover:bg-orange-400 transition-colors inline-flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              تأیید و افزودن {toPersianDigits(pendingParse.rows.length)} ردیف
            </button>
          </div>
        </div>
      )}

      {/* Quick Paste Form */}
      {importMode === 'paste' && (
        <form
          onSubmit={handlePasteImport}
          className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-100">
              استخراج شماره‌ها از متن کپی‌شده
            </h2>
            <button
              type="button"
              onClick={() => setImportMode('none')}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            rows={4}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder={'شماره‌ها را در هر خط یا با کاما وارد کنید (می‌تواند شامل نام هم باشد):\nعلی رضایی - 09123456789\n۰۹۳۵۱۲۳۴۵۶۷\n+989198765432'}
            className="w-full p-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={pasteGroup}
              onChange={(e) => setPasteGroup(e.target.value)}
              placeholder="نام گروه (مثلاً: ثبت سریع)"
              className="min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500 sm:w-56"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-orange-500 rounded-xl hover:bg-orange-400 transition-colors"
            >
              استخراج و افزودن شماره‌ها
            </button>
          </div>
        </form>
      )}

      {/* Single Add Form */}
      {importMode === 'single' && (
        <form
          onSubmit={handleSingleAdd}
          className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-stone-100">افزودن یک مخاطب جدید</h2>
            <button
              type="button"
              onClick={() => setImportMode('none')}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={singleName}
              onChange={(e) => setSingleName(e.target.value)}
              placeholder="نام (اختیاری)"
              className="min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
            />
            <input
              type="tel"
              dir="ltr"
              value={singlePhone}
              onChange={(e) => setSinglePhone(e.target.value)}
              placeholder="09123456789"
              required
              className="min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm font-mono text-stone-100 focus:outline-none focus:border-orange-500 text-left"
            />
            <input
              type="text"
              value={singleGroup}
              onChange={(e) => setSingleGroup(e.target.value)}
              placeholder="گروه"
              className="min-h-[44px] px-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 text-sm font-bold text-stone-950 bg-orange-500 rounded-xl hover:bg-orange-400 transition-colors inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              ثبت مخاطب
            </button>
          </div>
        </form>
      )}

      {/* Contacts List & Filters */}
      {contacts.length > 0 ? (
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl overflow-hidden">
          {/* Filter Toolbar */}
          <div className="p-4 border-b border-[#2c2722] space-y-3">
            <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
              <div className="relative flex-1 max-w-md">
                <Search className="w-4 h-4 text-stone-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="جست‌وجوی نام، شماره یا گروه..."
                  className="w-full min-h-[44px] pr-10 pl-3 bg-[#13110f] border border-[#2d2924] rounded-xl text-sm text-stone-100 focus:outline-none focus:border-orange-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex p-1 bg-[#13110f] border border-[#2d2924] rounded-xl">
                  {(['all', 'valid', 'invalid'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setValidityFilter(mode)}
                      className={`min-h-[36px] px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        validityFilter === mode
                          ? 'bg-orange-500 text-stone-950 font-bold'
                          : 'text-stone-400 hover:text-stone-100'
                      }`}
                    >
                      {mode === 'all'
                        ? 'همه'
                        : mode === 'valid'
                          ? 'معتبر'
                          : 'نامعتبر'}
                    </button>
                  ))}
                </div>

                {invalidCount > 0 && (
                  <button
                    type="button"
                    onClick={onDeleteInvalid}
                    className="min-h-[44px] px-3 text-xs font-medium text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors whitespace-nowrap"
                  >
                    حذف نامعتبرها
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => exportContactsToCsv(filteredContacts)}
                  className="min-h-[44px] px-3 text-xs font-medium text-stone-200 hover:bg-white/5 rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  خروجی CSV
                </button>

                <button
                  type="button"
                  onClick={onClearAll}
                  className="min-h-[44px] px-3 text-xs font-medium text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors whitespace-nowrap"
                >
                  پاک کردن همه
                </button>
              </div>
            </div>

            {/* Group Selector Bar */}
            {groups.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedGroupFilter('all')}
                  className={`min-h-[36px] px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    selectedGroupFilter === 'all'
                      ? 'bg-orange-500/20 text-orange-300 border-orange-500/50'
                      : 'bg-[#13110f] text-stone-400 border-[#2d2924] hover:border-[#3e3832]'
                  }`}
                >
                  همه گروه‌ها ({toPersianDigits(contacts.length)})
                </button>
                {groups.map((g) => (
                  <button
                    key={g.name}
                    type="button"
                    onClick={() => setSelectedGroupFilter(g.name)}
                    className={`min-h-[36px] px-3 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      selectedGroupFilter === g.name
                        ? 'bg-orange-500/20 text-orange-300 border-orange-500/50'
                        : 'bg-[#13110f] text-stone-400 border-[#2d2924] hover:border-[#3e3832]'
                    }`}
                  >
                    {g.name} ({toPersianDigits(g.count)})
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Quick CTA Banner to Compose */}
          <div className="px-4 py-3 bg-[#13110f] border-b border-[#2c2722] flex items-center justify-between gap-3">
            <span className="text-xs text-stone-400">
              نمایش <strong className="tabular-nums text-stone-100">{toPersianDigits(filteredContacts.length)}</strong> مخاطب
              {selectedGroupFilter !== 'all' ? ` در گروه «${selectedGroupFilter}»` : ''}
            </span>
            <button
              type="button"
              onClick={() => onSendToGroup(selectedGroupFilter)}
              className="min-h-[40px] px-4 py-1.5 text-xs font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              ارسال پیامک به این لیست
            </button>
          </div>

          {/* Responsive Table / Mobile Rows */}
          <div className="divide-y divide-[#25211d] max-h-[520px] overflow-y-auto">
            {filteredContacts.map((contact) => (
              <div
                key={contact.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span
                      className="font-mono text-sm font-semibold text-stone-100 tabular-nums"
                      dir="ltr"
                    >
                      {contact.phone}
                    </span>
                    {contact.name && (
                      <span className="text-sm text-stone-300 truncate">
                        {contact.name}
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-xs text-stone-400">
                    <span>{contact.group}</span>
                    <span aria-hidden="true">·</span>
                    <span>{contact.carrier}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        contact.isValid
                          ? 'text-emerald-400 font-medium'
                          : 'text-rose-400 font-medium'
                      }
                    >
                      {contact.isValid ? 'معتبر' : 'نیازمند اصلاح'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteContact(contact.id)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition-colors shrink-0"
                  aria-label="حذف مخاطب"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {filteredContacts.length === 0 && (
              <div className="py-12 text-center text-sm text-stone-400">
                مخاطبی با این فیلتر پیدا نشد.
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-[#1c1a17] border border-[#2d2924] rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-stone-100">
            هنوز شماره‌ای در لیست شما ثبت نشده است
          </p>
          <p className="mt-1 text-xs text-stone-400 max-w-md mx-auto leading-relaxed">
            مخاطبین گوشی را مستقیم انتخاب کنید یا فایل اکسل، CSV یا دفترچه تلفن گوشی خود را از کادر بالا بارگذاری نمایید.
          </p>
        </div>
      )}
    </div>
  );
};
