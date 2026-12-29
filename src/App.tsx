import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Headset,
  MessageSquareText,
  Phone,
  RotateCcw,
  Settings,
  Users,
} from 'lucide-react';
import { ComposeView } from './components/ComposeView';
import { ContactsView } from './components/ContactsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { SupportView } from './components/SupportView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import {
  AppTab,
  Campaign,
  Contact,
  GatewaySettings,
  SmsTemplate,
} from './types';
import { toPersianDigits } from './utils/phone';
import {
  loadActiveCampaignId,
  loadCampaigns,
  loadContacts,
  loadDraftMessage,
  loadSettings,
  loadTemplates,
  saveActiveCampaignId,
  saveCampaigns,
  saveContacts,
  saveDraftMessage,
  saveSettings,
  saveTemplates,
} from './utils/storage';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('compose');

  const [contacts, setContacts] = useState<Contact[]>(() => loadContacts());
  const [templates, setTemplates] = useState<SmsTemplate[]>(() => loadTemplates());
  const [campaigns, setCampaigns] = useState<Campaign[]>(() => loadCampaigns());
  const [settings, setSettings] = useState<GatewaySettings>(() => loadSettings());
  const [draftMessage, setDraftMessage] = useState<string>(() =>
    loadDraftMessage()
  );

  const [activeCampaignId, setActiveCampaignId] = useState<string | null>(() =>
    loadActiveCampaignId()
  );
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [hasExited, setHasExited] = useState(false);

  useEffect(() => {
    saveActiveCampaignId(activeCampaignId);
  }, [activeCampaignId]);

  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  useEffect(() => {
    saveCampaigns(campaigns);
  }, [campaigns]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    saveDraftMessage(draftMessage);
  }, [draftMessage]);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.id === activeCampaignId) || null,
    [campaigns, activeCampaignId]
  );

  const validContactCount = useMemo(
    () => contacts.filter((c) => c.isValid).length,
    [contacts]
  );

  const handleAddContacts = (newContacts: Contact[]) => {
    if (newContacts.length === 0) return;
    setContacts((prev) => [...newContacts, ...prev]);
  };

  const handleDeleteContact = (id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
  };

  const handleDeleteInvalid = () => {
    setContacts((prev) => prev.filter((c) => c.isValid));
  };

  const handleClearAllContacts = () => {
    setContacts([]);
  };

  const handleSaveTemplate = (title: string, body: string) => {
    const next: SmsTemplate = {
      id: `tpl_${Date.now()}`,
      title,
      body,
      updatedAt: new Date().toISOString(),
    };
    setTemplates((prev) => [next, ...prev]);
  };

  const handleDeleteTemplate = (id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  };

  const handleStartCampaign = (campaign: Campaign) => {
    setCampaigns((prev) => [campaign, ...prev]);
    setActiveCampaignId(campaign.id);
  };

  const handleUpdateCampaign = (updated: Campaign) => {
    setCampaigns((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
  };

  const handleResumeCampaign = (campaign: Campaign, retryFailed: boolean) => {
    if (retryFailed) {
      const reset: Campaign = {
        ...campaign,
        completedAt: undefined,
        recipients: campaign.recipients.map((r) =>
          r.status === 'failed' ? { ...r, status: 'pending', errorMessage: undefined } : r
        ),
      };
      handleUpdateCampaign(reset);
    }
    setActiveCampaignId(campaign.id);
    setActiveTab('compose');
  };

  const handleDeleteCampaign = (id: string) => {
    if (activeCampaignId === id) {
      setActiveCampaignId(null);
    }
    setCampaigns((prev) => prev.filter((c) => c.id !== id));
  };

  const navItems: {
    id: AppTab;
    label: string;
    mobileLabel: string;
    icon: typeof MessageSquareText;
  }[] = [
    { id: 'compose', label: 'ارسال پیامک', mobileLabel: 'ارسال', icon: MessageSquareText },
    { id: 'contacts', label: 'مخاطبین و فایل', mobileLabel: 'مخاطبین', icon: Users },
    { id: 'reports', label: 'گزارش ارسال', mobileLabel: 'گزارش‌ها', icon: BarChart3 },
    { id: 'settings', label: 'تنظیمات خط', mobileLabel: 'تنظیمات', icon: Settings },
    { id: 'support', label: 'پشتیبانی', mobileLabel: 'پشتیبانی', icon: Headset },
  ];

  const handleConfirmExit = () => {
    setShowExitConfirm(false);
    setHasExited(true);
    try {
      window.close();
    } catch {
      // Browser tab close may be blocked; exited screen remains active
    }
  };

  if (hasExited) {
    return (
      <div className="min-h-screen text-stone-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#1c1a17] border border-[#2f2a24] rounded-3xl p-7 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-orange-400 to-orange-600 text-stone-950 shadow-lg shadow-orange-500/25 flex items-center justify-center">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-8 h-8"
              aria-hidden="true"
            >
              <path d="M12 3v9" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
          </div>

          <div className="space-y-2">
            <h1 className="text-lg font-bold text-stone-100">
              از برنامه خط‌رسان خارج شدید
            </h1>
            <p className="text-xs text-stone-400 leading-relaxed">
              فهرست شماره‌ها، قالب‌ها و گزارش‌های شما روی دستگاه ذخیره مانده است. اکنون می‌توانید این صفحه را ببندید.
            </p>
          </div>

          <div className="bg-[#13110f] border border-[#2d2822] rounded-2xl p-4 space-y-2">
            <span className="block text-xs text-stone-400">پشتیبانی برنامه</span>
            <a
              href="tel:09139557028"
              dir="ltr"
              className="inline-flex items-center gap-2 text-base font-bold font-mono text-orange-400 hover:text-orange-300 tabular-nums"
            >
              <Phone className="w-4 h-4" />
              {toPersianDigits('09139557028')}
            </a>
          </div>

          <button
            type="button"
            onClick={() => setHasExited(false)}
            className="w-full min-h-[48px] px-5 py-2.5 text-sm font-bold text-stone-950 bg-orange-500 hover:bg-orange-400 rounded-xl transition-colors inline-flex items-center justify-center gap-2"
          >
            <RotateCcw className="w-4 h-4" />
            ورود مجدد به برنامه
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-stone-100 flex flex-col lg:flex-row">
      {/* Desktop Navigation Rail (Right side in RTL) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#161412]/95 border-l border-[#2c2722] sticky top-0 h-screen">
        <div className="px-6 py-5 border-b border-[#2c2722]">
          <span className="text-xl font-bold tracking-tight whitespace-nowrap">
            <span className="text-stone-100">خط‌</span>
            <span className="text-orange-500">رسان</span>
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1.5" aria-label="ناوبری اصلی">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-orange-500/15 border border-orange-500/35 text-orange-400 font-semibold'
                    : 'text-stone-400 border border-transparent hover:bg-white/5 hover:text-stone-100'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-orange-400' : 'text-stone-500'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#2c2722] space-y-3">
          <div className="text-xs text-stone-400 space-y-1.5 px-1">
            <div className="flex items-center justify-between">
              <span>شماره‌های معتبر</span>
              <span className="font-semibold text-stone-100 tabular-nums">
                {toPersianDigits(validContactCount)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>کمپین‌های ثبت‌شده</span>
              <span className="font-semibold text-stone-100 tabular-nums">
                {toPersianDigits(campaigns.length)}
              </span>
            </div>
          </div>

          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="group w-full min-h-[46px] px-3 py-2 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.98] text-stone-950 shadow-md shadow-orange-950/30 transition-all duration-150 flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-lg bg-stone-950/15 border border-stone-950/15 flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-3.5 h-3.5"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </span>
              <span className="text-xs font-bold whitespace-nowrap">
                خروج از برنامه
              </span>
            </span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-3.5 h-3.5 text-stone-900 shrink-0"
              aria-hidden="true"
            >
              <path d="M12 3v9" />
              <path d="M18.36 6.64a9 9 0 1 1-12.73 0" />
            </svg>
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar (Scrolls naturally to preserve <=15% sticky cap with bottom nav) */}
      <header className="lg:hidden bg-[#161412]/90 border-b border-[#2c2722] px-4 h-14 flex items-center justify-between gap-4">
        <span className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0">
          <span className="text-stone-100">خط‌</span>
          <span className="text-orange-500">رسان</span>
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            className="group min-h-[40px] px-3 py-1.5 rounded-xl bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 active:scale-[0.98] text-stone-950 shadow-sm shadow-orange-950/30 transition-all duration-150 inline-flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="w-6 h-6 rounded-lg bg-stone-950/15 border border-stone-950/15 flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-3.5 h-3.5"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </span>
            <span className="text-xs font-bold">خروج از برنامه</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-8 pb-24 lg:pb-10">
        <div className="max-w-6xl mx-auto">
          {activeTab === 'compose' && (
            <ComposeView
              contacts={contacts}
              templates={templates}
              settings={settings}
              draftMessage={draftMessage}
              activeCampaign={activeCampaign}
              onDraftMessageChange={setDraftMessage}
              onAddContacts={handleAddContacts}
              onSaveTemplate={handleSaveTemplate}
              onStartCampaign={handleStartCampaign}
              onUpdateCampaign={handleUpdateCampaign}
              onClearActiveCampaign={() => setActiveCampaignId(null)}
              onNavigateToContacts={() => setActiveTab('contacts')}
              onNavigateToSettings={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'contacts' && (
            <ContactsView
              contacts={contacts}
              phoneFormat={settings.phoneFormat}
              onAddContacts={handleAddContacts}
              onDeleteContact={handleDeleteContact}
              onDeleteInvalid={handleDeleteInvalid}
              onClearAll={handleClearAllContacts}
              onSendToGroup={() => {
                setActiveCampaignId(null);
                setActiveTab('compose');
              }}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsView
              campaigns={campaigns}
              onResumeCampaign={handleResumeCampaign}
              onDeleteCampaign={handleDeleteCampaign}
              onNavigateToCompose={() => setActiveTab('compose')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={settings}
              templates={templates}
              onUpdateSettings={setSettings}
              onDeleteTemplate={handleDeleteTemplate}
              onRequestExit={() => setShowExitConfirm(true)}
            />
          )}

          {activeTab === 'support' && <SupportView />}
        </div>
      </main>

      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-dialog-title"
        >
          <div className="w-full max-w-sm bg-[#1c1a17] border border-[#2f2a24] rounded-3xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-400 to-orange-600 text-stone-950 shadow-md shadow-orange-950/30 flex items-center justify-center shrink-0">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-6 h-6"
                  aria-hidden="true"
                >
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </div>
              <div>
                <h2
                  id="exit-dialog-title"
                  className="text-base font-bold text-stone-100"
                >
                  خروج از برنامه خط‌رسان
                </h2>
                <p className="mt-1 text-xs text-stone-400 leading-relaxed">
                  آیا می‌خواهید از برنامه خارج شوید؟ مخاطبین، قالب‌ها و تنظیمات خط شما روی دستگاه ذخیره می‌ماند.
                </p>
              </div>
            </div>

            <div className="bg-[#13110f] border border-[#2d2822] rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-stone-400">پشتیبانی برنامه:</span>
              <a
                href="tel:09139557028"
                dir="ltr"
                className="font-mono font-bold text-orange-400 tabular-nums"
              >
                {toPersianDigits('09139557028')}
              </a>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-stone-200 bg-[#272420] hover:bg-[#322e29] rounded-xl transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="min-h-[44px] px-4 py-2 text-xs font-bold text-stone-950 bg-gradient-to-l from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 rounded-xl transition-all active:scale-[0.98]"
              >
                بله، خروج از برنامه
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Thumb-Zone Tab Bar (Single Sticky Bar <= 10% viewport height) */}
      <nav
        aria-label="منوی پایین موبایل"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#181614]/95 backdrop-blur-md border-t border-[#2c2722] grid grid-cols-5 h-16 px-2 gap-1 pb-safe"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] my-1.5 rounded-2xl px-1 transition-colors ${
                isActive
                  ? 'bg-orange-500/18 text-orange-400'
                  : 'text-stone-400 hover:text-stone-200'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={isActive ? 2.25 : 1.75} />
              <span className="text-[10px] font-medium mt-1 whitespace-nowrap">
                {item.mobileLabel}
              </span>
            </button>
          );
        })}
      </nav>
      <OfflineIndicator />
    </div>
  );
}
