import { PhoneFormatPreference, SmsSeparatorPreference } from '../types';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toEnglishDigits(input: string): string {
  let result = input;
  for (let i = 0; i < 10; i++) {
    result = result.replaceAll(PERSIAN_DIGITS[i], String(i));
    result = result.replaceAll(ARABIC_DIGITS[i], String(i));
  }
  return result;
}

export function toPersianDigits(value: number | string): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function detectCarrier(localPhone: string): string {
  if (!localPhone.startsWith('09') || localPhone.length !== 11) {
    return localPhone.startsWith('+') ? 'بین‌المللی' : 'نامشخص';
  }
  const prefix3 = localPhone.slice(0, 3);
  const prefix4 = localPhone.slice(0, 4);

  if (['091', '099'].includes(prefix3)) {
    if (prefix4 === '0998') return 'شاتل موبایل';
    if (prefix4 === '0999') return 'آپتل / سامانتل';
    return 'همراه اول';
  }
  if (prefix3 === '090' || prefix3 === '093') {
    if (prefix4 === '0932') return 'تالیا';
    return 'ایرانسل';
  }
  if (prefix3 === '092') {
    return 'رایتل';
  }
  return 'سایر اپراتورها';
}

export interface NormalizedPhoneResult {
  normalized: string;
  isValid: boolean;
  carrier: string;
}

export function normalizePhoneNumber(
  rawInput: string,
  format: PhoneFormatPreference = 'local'
): NormalizedPhoneResult {
  const cleaned = toEnglishDigits(rawInput || '')
    .replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, '')
    .replace(/[\s\-().]/g, '')
    .trim();

  if (!cleaned) {
    return { normalized: '', isValid: false, carrier: 'نامشخص' };
  }

  let digits = cleaned;

  // Handle +98, 0098, 98 prefixes for Iran mobile numbers
  if (digits.startsWith('+98')) {
    digits = '0' + digits.slice(3);
  } else if (digits.startsWith('0098')) {
    digits = '0' + digits.slice(4);
  } else if (digits.startsWith('98') && digits.length === 12 && digits[2] === '9') {
    digits = '0' + digits.slice(2);
  } else if (digits.startsWith('9') && digits.length === 10) {
    digits = '0' + digits;
  }

  // Standard Iranian mobile: 09xxxxxxxxx (11 digits)
  if (/^09\d{9}$/.test(digits)) {
    const carrier = detectCarrier(digits);
    const formatted =
      format === 'international' ? `+98${digits.slice(1)}` : digits;
    return {
      normalized: formatted,
      isValid: true,
      carrier,
    };
  }

  // International mobile fallback (+countrycode...)
  if (/^\+\d{10,15}$/.test(cleaned)) {
    return {
      normalized: cleaned,
      isValid: true,
      carrier: 'بین‌المللی',
    };
  }

  return {
    normalized: cleaned,
    isValid: false,
    carrier: 'نامعتبر',
  };
}

// GSM-7 basic + extended characters
const GSM_7_REGEX =
  /^[@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&'()*+,\-./0-9:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà^{}\\[~\]|€]*$/;

export interface SmsSegmentStats {
  length: number;
  encoding: 'GSM-7' | 'UCS-2';
  parts: number;
  remainingInCurrentPart: number;
  perPartLimit: number;
}

export function calculateSmsStats(text: string): SmsSegmentStats {
  const length = text.length;
  if (length === 0) {
    return {
      length: 0,
      encoding: 'UCS-2',
      parts: 0,
      remainingInCurrentPart: 70,
      perPartLimit: 70,
    };
  }

  const isGsm = GSM_7_REGEX.test(text);
  if (isGsm) {
    if (length <= 160) {
      return {
        length,
        encoding: 'GSM-7',
        parts: 1,
        remainingInCurrentPart: 160 - length,
        perPartLimit: 160,
      };
    }
    const parts = Math.ceil(length / 153);
    const remaining = parts * 153 - length;
    return {
      length,
      encoding: 'GSM-7',
      parts,
      remainingInCurrentPart: remaining,
      perPartLimit: 153,
    };
  }

  // Persian / Unicode (UCS-2)
  if (length <= 70) {
    return {
      length,
      encoding: 'UCS-2',
      parts: 1,
      remainingInCurrentPart: 70 - length,
      perPartLimit: 70,
    };
  }
  const parts = Math.ceil(length / 67);
  const remaining = parts * 67 - length;
  return {
    length,
    encoding: 'UCS-2',
    parts,
    remainingInCurrentPart: remaining,
    perPartLimit: 67,
  };
}

export function renderMessageTemplate(
  template: string,
  contact: { name: string; phone: string; group: string }
): string {
  const displayName = contact.name.trim() || 'دوست عزیز';
  const displayGroup = contact.group.trim() || 'مشتریان';
  return template
    .replaceAll('{نام}', displayName)
    .replaceAll('{شماره}', contact.phone)
    .replaceAll('{گروه}', displayGroup);
}

export function buildSmsUri(
  phones: string[],
  body: string,
  separator: SmsSeparatorPreference = ','
): string {
  const joinedPhones = phones.join(separator);
  const encodedBody = encodeURIComponent(body);
  const isIOS =
    typeof navigator !== 'undefined' &&
    /iPad|iPhone|iPod/.test(navigator.userAgent);

  if (isIOS) {
    return `sms:${joinedPhones}${body ? `?&body=${encodedBody}` : ''}`;
  }
  return `sms:${joinedPhones}${body ? `?body=${encodedBody}` : ''}`;
}
