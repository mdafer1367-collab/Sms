import {
  Campaign,
  Contact,
  GatewaySettings,
  SmsTemplate,
} from '../types';

const KEYS = {
  CONTACTS: 'khatresan_contacts_v1',
  TEMPLATES: 'khatresan_templates_v1',
  CAMPAIGNS: 'khatresan_campaigns_v1',
  SETTINGS: 'khatresan_settings_v2',
  LEGACY_SETTINGS: 'khatresan_settings_v1',
  DRAFT_MESSAGE: 'khatresan_draft_message_v1',
  ACTIVE_CAMPAIGN_ID: 'khatresan_active_campaign_id_v1',
};

export const DEFAULT_SETTINGS: GatewaySettings = {
  phoneFormat: 'local',
  batchSize: 15,
  smsSeparator: ',',
  gatewayEnabled: false,
  gatewayPreset: 'macrodroid',
  gatewayUrl: '',
  gatewayMethod: 'GET',
  gatewayAuthHeader: '',
  gatewayUsername: '',
  gatewayPassword: '',
  minDelaySec: 4,
  maxDelaySec: 8,
};

export const DEFAULT_TEMPLATES: SmsTemplate[] = [
  {
    id: 'tpl_welcome',
    title: 'اطلاع‌رسانی فروش ویژه',
    body: 'سلام {نام} عزیز، جشنواره تخفیف ویژه این هفته آغاز شد. برای ثبت سفارش با همین شماره تماس بگیرید.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tpl_reminder',
    title: 'یادآوری نوبت یا جلسه',
    body: 'سلام {نام} گرامی، یادآوری می‌کنیم زمان قرار ملاقات شما فردا تنظیم شده است. در صورت نیاز به تغییر به ما اطلاع دهید.',
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tpl_announce',
    title: 'اطلاع‌رسانی عمومی بدون متغیر',
    body: 'مشتری گرامی، آدرس جدید فروشگاه ما افتتاح شد. منتظر دیدار شما هستیم.',
    updatedAt: new Date().toISOString(),
  },
];

function safeParse<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSave<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadContacts(): Contact[] {
  return safeParse<Contact[]>(KEYS.CONTACTS, []);
}

export function saveContacts(contacts: Contact[]): void {
  safeSave(KEYS.CONTACTS, contacts);
}

export function loadTemplates(): SmsTemplate[] {
  return safeParse<SmsTemplate[]>(KEYS.TEMPLATES, DEFAULT_TEMPLATES);
}

export function saveTemplates(templates: SmsTemplate[]): void {
  safeSave(KEYS.TEMPLATES, templates);
}

export function loadCampaigns(): Campaign[] {
  return safeParse<Campaign[]>(KEYS.CAMPAIGNS, []);
}

export function saveCampaigns(campaigns: Campaign[]): void {
  safeSave(KEYS.CAMPAIGNS, campaigns);
}

export function loadSettings(): GatewaySettings {
  const v2 = safeParse<Partial<GatewaySettings> | null>(KEYS.SETTINGS, null);
  if (v2) {
    const upgradedUrl =
      v2.gatewayUrl === 'https://api.sms-gate.app/3rdparty/v1/message'
        ? 'https://api.sms-gate.app/3rdparty/v1/messages'
        : v2.gatewayUrl;
    return { ...DEFAULT_SETTINGS, ...v2, gatewayUrl: upgradedUrl ?? DEFAULT_SETTINGS.gatewayUrl };
  }
  const legacy = safeParse<Partial<GatewaySettings>>(KEYS.LEGACY_SETTINGS, {});
  const cleanedLegacyUrl =
    legacy.gatewayUrl === 'http://127.0.0.1:8080/send'
      ? ''
      : legacy.gatewayUrl === 'https://api.sms-gate.app/3rdparty/v1/message'
        ? 'https://api.sms-gate.app/3rdparty/v1/messages'
        : legacy.gatewayUrl || '';
  return {
    ...DEFAULT_SETTINGS,
    ...legacy,
    gatewayUrl: cleanedLegacyUrl,
    gatewayMethod: legacy.gatewayMethod || 'GET',
  };
}

export function saveSettings(settings: GatewaySettings): void {
  safeSave(KEYS.SETTINGS, settings);
}

export function loadDraftMessage(): string {
  try {
    return localStorage.getItem(KEYS.DRAFT_MESSAGE) || DEFAULT_TEMPLATES[0].body;
  } catch {
    return DEFAULT_TEMPLATES[0].body;
  }
}

export function saveDraftMessage(text: string): void {
  try {
    localStorage.setItem(KEYS.DRAFT_MESSAGE, text);
  } catch {
    // Ignore
  }
}

export function loadActiveCampaignId(): string | null {
  try {
    return localStorage.getItem(KEYS.ACTIVE_CAMPAIGN_ID);
  } catch {
    return null;
  }
}

export function saveActiveCampaignId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(KEYS.ACTIVE_CAMPAIGN_ID, id);
    } else {
      localStorage.removeItem(KEYS.ACTIVE_CAMPAIGN_ID);
    }
  } catch {
    // Ignore
  }
}
