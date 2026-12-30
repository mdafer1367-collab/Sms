import { Capacitor } from '@capacitor/core';
import { Contacts } from '@capacitor-community/contacts';
import { Contact, PhoneFormatPreference } from '../types';
import { normalizePhoneNumber } from './phone';

interface DevicePickedContact {
  name?: string[];
  tel?: string[];
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: string[],
      options?: { multiple?: boolean }
    ) => Promise<DevicePickedContact[]>;
    getProperties?: () => Promise<string[]>;
  };
}

export interface DeviceContactPickResult {
  ok: boolean;
  cancelled?: boolean;
  contactsToAdd: Contact[];
  duplicateCount: number;
  invalidCount: number;
  needsStandaloneTab?: boolean;
  unsupportedBrowser?: boolean;
  error?: string;
}

export function isEmbeddedIframe(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export async function pickDeviceContacts(
  phoneFormat: PhoneFormatPreference,
  existingPhones: Set<string>
): Promise<DeviceContactPickResult> {
  // Native Android / iOS APK flow via Capacitor Contacts plugin
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await Contacts.requestPermissions();
      if (perm.contacts !== 'granted' && perm.contacts !== 'limited') {
        return {
          ok: false,
          contactsToAdd: [],
          duplicateCount: 0,
          invalidCount: 0,
          error:
            'دسترسی به مخاطبین در تنظیمات گوشی تایید نشد. لطفاً مجوز Contacts را برای خط‌رسان فعال کنید.',
        };
      }

      const result = await Contacts.getContacts({
        projection: {
          name: true,
          phones: true,
        },
      });

      const seen = new Set<string>(existingPhones);
      const contactsToAdd: Contact[] = [];
      let duplicateCount = 0;
      let invalidCount = 0;
      const now = new Date().toISOString();

      (result.contacts || []).forEach((person, pIdx) => {
        const displayName = (
          person.name?.display ||
          [person.name?.given, person.name?.family].filter(Boolean).join(' ') ||
          ''
        ).trim();

        (person.phones || []).forEach((phoneEntry, tIdx) => {
          const cleanedRaw = (phoneEntry.number || '').trim();
          if (!cleanedRaw) return;

          const norm = normalizePhoneNumber(cleanedRaw, phoneFormat);
          if (!norm.isValid) {
            invalidCount++;
          }

          const dedupeKey = norm.isValid ? norm.normalized : cleanedRaw;
          if (seen.has(dedupeKey)) {
            duplicateCount++;
            return;
          }
          seen.add(dedupeKey);

          contactsToAdd.push({
            id: `cnt_${Date.now()}_${pIdx}_${tIdx}_${Math.random().toString(36).slice(2, 7)}`,
            name: displayName,
            phone: norm.normalized || cleanedRaw,
            rawPhone: cleanedRaw,
            group: 'مخاطبین گوشی',
            carrier: norm.carrier,
            isValid: norm.isValid,
            addedAt: now,
          });
        });
      });

      return {
        ok: true,
        contactsToAdd,
        duplicateCount,
        invalidCount,
      };
    } catch {
      return {
        ok: false,
        contactsToAdd: [],
        duplicateCount: 0,
        invalidCount: 0,
        error: 'خطا در خواندن دفترچه تلفن گوشی. دسترسی مخاطبین را بررسی کنید.',
      };
    }
  }

  const nav =
    typeof navigator !== 'undefined'
      ? (navigator as NavigatorWithContacts)
      : null;

  if (!nav?.contacts?.select) {
    if (isEmbeddedIframe()) {
      return {
        ok: false,
        contactsToAdd: [],
        duplicateCount: 0,
        invalidCount: 0,
        needsStandaloneTab: true,
        error:
          'مرورگر اجازه دسترسی به مخاطبین گوشی را داخل پیش‌نمایش نمی‌دهد. برنامه را در تب مستقل کروم گوشی باز کنید یا فایل مخاطبین (.vcf) را انتخاب نمایید.',
      };
    }

    return {
      ok: false,
      contactsToAdd: [],
      duplicateCount: 0,
      invalidCount: 0,
      unsupportedBrowser: true,
      error:
        'انتخاب مستقیم مخاطبین گوشی در مرورگر Chrome اندروید فعال است. در این مرورگر می‌توانید از گزینه «انتخاب فایل مخاطبین (.vcf)» استفاده کنید.',
    };
  }

  try {
    const props = ['name', 'tel'];
    const picked = await nav.contacts.select(props, { multiple: true });

    if (!picked || picked.length === 0) {
      return {
        ok: true,
        cancelled: true,
        contactsToAdd: [],
        duplicateCount: 0,
        invalidCount: 0,
      };
    }

    const seen = new Set<string>(existingPhones);
    const contactsToAdd: Contact[] = [];
    let duplicateCount = 0;
    let invalidCount = 0;
    const now = new Date().toISOString();

    picked.forEach((person, pIdx) => {
      const displayName = (person.name?.[0] ?? '').trim();
      const tels = person.tel ?? [];

      tels.forEach((rawTel, tIdx) => {
        const cleanedRaw = rawTel.trim();
        if (!cleanedRaw) return;

        const norm = normalizePhoneNumber(cleanedRaw, phoneFormat);
        if (!norm.isValid) {
          invalidCount++;
        }

        const dedupeKey = norm.isValid ? norm.normalized : cleanedRaw;
        if (seen.has(dedupeKey)) {
          duplicateCount++;
          return;
        }
        seen.add(dedupeKey);

        contactsToAdd.push({
          id: `cnt_${Date.now()}_${pIdx}_${tIdx}_${Math.random().toString(36).slice(2, 7)}`,
          name: displayName,
          phone: norm.normalized || cleanedRaw,
          rawPhone: cleanedRaw,
          group: 'مخاطبین گوشی',
          carrier: norm.carrier,
          isValid: norm.isValid,
          addedAt: now,
        });
      });
    });

    return {
      ok: true,
      contactsToAdd,
      duplicateCount,
      invalidCount,
    };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    const msg = err instanceof Error ? err.message : '';

    if (
      name === 'SecurityError' ||
      msg.toLowerCase().includes('top-level') ||
      isEmbeddedIframe()
    ) {
      return {
        ok: false,
        contactsToAdd: [],
        duplicateCount: 0,
        invalidCount: 0,
        needsStandaloneTab: true,
        error:
          'دسترسی به دفترچه تلفن فقط در تب مستقل مرورگر Chrome اندروید مجاز است (در پیش‌نمایش مسدود می‌شود). روی دکمه زیر بزنید تا برنامه در تب جدید باز شود.',
      };
    }

    return {
      ok: false,
      contactsToAdd: [],
      duplicateCount: 0,
      invalidCount: 0,
      error: 'امکان خواندن مخاطبین گوشی وجود نداشت. می‌توانید فایل .vcf مخاطبین را وارد کنید.',
    };
  }
}
