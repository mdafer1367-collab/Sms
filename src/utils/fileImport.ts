import * as XLSX from 'xlsx';
import {
  Campaign,
  Contact,
  ParsedSpreadsheet,
  PhoneFormatPreference,
} from '../types';
import { normalizePhoneNumber, toEnglishDigits } from './phone';

function detectDelimiter(sampleLines: string[]): string {
  const delimiters = [',', ';', '\t'];
  let bestDelim = ',';
  let bestScore = 0;

  for (const delim of delimiters) {
    const counts = sampleLines.map((line) => line.split(delim).length);
    const maxCols = Math.max(...counts);
    if (maxCols > 1 && maxCols > bestScore) {
      bestScore = maxCols;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function guessColumns(rows: string[][]): {
  hasHeaderRow: boolean;
  suggestedPhoneCol: number;
  suggestedNameCol: number;
  suggestedGroupCol: number;
} {
  if (rows.length === 0) {
    return {
      hasHeaderRow: false,
      suggestedPhoneCol: 0,
      suggestedNameCol: -1,
      suggestedGroupCol: -1,
    };
  }

  const firstRow = rows[0];
  const colCount = Math.max(...rows.slice(0, 15).map((r) => r.length));

  // Check if first row looks like header labels rather than phone numbers
  const firstRowHasPhone = firstRow.some((cell) => {
    const norm = normalizePhoneNumber(cell);
    return norm.isValid;
  });

  const headerKeywords = [
    'شماره',
    'موبایل',
    'تلفن',
    'همراه',
    'نام',
    'فامیلی',
    'گروه',
    'دسته',
    'phone',
    'mobile',
    'tel',
    'number',
    'name',
    'group',
  ];
  const firstRowMatchesKeyword = firstRow.some((cell) =>
    headerKeywords.some((kw) => cell.toLowerCase().includes(kw))
  );

  const hasHeaderRow = !firstRowHasPhone && (firstRowMatchesKeyword || rows.length > 1);
  const dataSample = hasHeaderRow ? rows.slice(1, 25) : rows.slice(0, 25);

  let suggestedPhoneCol = 0;
  let bestPhoneScore = -1;

  for (let c = 0; c < colCount; c++) {
    let validCount = 0;
    for (const r of dataSample) {
      if (r[c] && normalizePhoneNumber(r[c]).isValid) {
        validCount++;
      }
    }
    if (validCount > bestPhoneScore) {
      bestPhoneScore = validCount;
      suggestedPhoneCol = c;
    }
  }

  // Fallback check via header name if data had formatting quirks
  if (bestPhoneScore <= 0 && hasHeaderRow) {
    const idx = firstRow.findIndex((h) =>
      ['شماره', 'موبایل', 'تلفن', 'phone', 'mobile', 'tel'].some((k) =>
        h.toLowerCase().includes(k)
      )
    );
    if (idx !== -1) suggestedPhoneCol = idx;
  }

  let suggestedNameCol = -1;
  if (hasHeaderRow) {
    suggestedNameCol = firstRow.findIndex(
      (h, idx) =>
        idx !== suggestedPhoneCol &&
        ['نام', 'اسم', 'مشتری', 'name', 'title', 'full'].some((k) =>
          h.toLowerCase().includes(k)
        )
    );
  }
  if (suggestedNameCol === -1 && colCount > 1) {
    for (let c = 0; c < colCount; c++) {
      if (c !== suggestedPhoneCol) {
        const hasText = dataSample.some(
          (r) => r[c] && r[c].trim().length > 1 && !normalizePhoneNumber(r[c]).isValid
        );
        if (hasText) {
          suggestedNameCol = c;
          break;
        }
      }
    }
  }

  let suggestedGroupCol = -1;
  if (hasHeaderRow) {
    suggestedGroupCol = firstRow.findIndex(
      (h, idx) =>
        idx !== suggestedPhoneCol &&
        idx !== suggestedNameCol &&
        ['گروه', 'دسته', 'برچسب', 'group', 'category', 'tag'].some((k) =>
          h.toLowerCase().includes(k)
        )
    );
  }

  return {
    hasHeaderRow,
    suggestedPhoneCol,
    suggestedNameCol,
    suggestedGroupCol,
  };
}

function parseVcf(text: string): ParsedSpreadsheet {
  const cards = text.split(/BEGIN:VCARD/i).slice(1);
  const rows: string[][] = [['نام مخاطب', 'شماره تماس', 'گروه']];

  for (const card of cards) {
    const lines = card.split(/\r?\n/);
    let name = '';
    let group = 'دفترچه تلفن';
    const phones: string[] = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (/^FN[:;]/i.test(line)) {
        const idx = line.indexOf(':');
        if (idx !== -1) name = line.slice(idx + 1).trim();
      } else if (/^CATEGORIES[:;]/i.test(line)) {
        const idx = line.indexOf(':');
        if (idx !== -1 && line.slice(idx + 1).trim()) {
          group = line.slice(idx + 1).trim();
        }
      } else if (/^TEL[;:]/i.test(line)) {
        const idx = line.indexOf(':');
        if (idx !== -1) {
          const tel = line.slice(idx + 1).trim();
          if (tel) phones.push(tel);
        }
      }
    }

    for (const phone of phones) {
      rows.push([name || 'مخاطب بدون نام', phone, group]);
    }
  }

  return {
    fileName: 'contacts.vcf',
    fileType: 'vcf',
    hasHeaderRow: true,
    headers: rows[0],
    rows: rows.slice(1),
    suggestedPhoneCol: 1,
    suggestedNameCol: 0,
    suggestedGroupCol: 2,
  };
}

export async function parseUploadedFile(file: File): Promise<ParsedSpreadsheet> {
  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = workbook.SheetNames[0];
    const sheet = workbook.Sheets[firstSheetName];
    const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
    });

    const rows = rawMatrix
      .map((row) =>
        (Array.isArray(row) ? row : []).map((cell) => String(cell ?? '').trim())
      )
      .filter((row) => row.some((cell) => cell !== ''));

    const guess = guessColumns(rows);
    const colCount = rows.length > 0 ? Math.max(...rows.map((r) => r.length)) : 1;
    const headers = guess.hasHeaderRow
      ? rows[0].map((h, i) => h || `ستون ${i + 1}`)
      : Array.from({ length: colCount }, (_, i) => `ستون ${i + 1}`);

    const bodyRows = guess.hasHeaderRow ? rows.slice(1) : rows;

    return {
      fileName: file.name,
      fileType: 'excel',
      hasHeaderRow: guess.hasHeaderRow,
      headers,
      rows: bodyRows,
      suggestedPhoneCol: guess.suggestedPhoneCol,
      suggestedNameCol: guess.suggestedNameCol,
      suggestedGroupCol: guess.suggestedGroupCol,
    };
  }

  const text = await file.text();
  const cleanText = text.replace(/^\uFEFF/, '');

  if (lowerName.endsWith('.vcf')) {
    const parsed = parseVcf(cleanText);
    return { ...parsed, fileName: file.name };
  }

  const lines = cleanText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      fileName: file.name,
      fileType: lowerName.endsWith('.csv') ? 'csv' : 'txt',
      hasHeaderRow: false,
      headers: ['ستون ۱'],
      rows: [],
      suggestedPhoneCol: 0,
      suggestedNameCol: -1,
      suggestedGroupCol: -1,
    };
  }

  const delimiter = detectDelimiter(lines.slice(0, 15));
  const rows = lines.map((line) => parseCsvLine(line, delimiter));
  const guess = guessColumns(rows);
  const colCount = Math.max(...rows.map((r) => r.length));
  const headers = guess.hasHeaderRow
    ? rows[0].map((h, i) => h || `ستون ${i + 1}`)
    : Array.from({ length: colCount }, (_, i) => `ستون ${i + 1}`);

  return {
    fileName: file.name,
    fileType: lowerName.endsWith('.csv') ? 'csv' : 'txt',
    hasHeaderRow: guess.hasHeaderRow,
    headers,
    rows: guess.hasHeaderRow ? rows.slice(1) : rows,
    suggestedPhoneCol: guess.suggestedPhoneCol,
    suggestedNameCol: guess.suggestedNameCol,
    suggestedGroupCol: guess.suggestedGroupCol,
  };
}

export function buildContactsFromParsed(
  parsed: ParsedSpreadsheet,
  options: {
    phoneCol: number;
    nameCol: number;
    groupCol: number;
    defaultGroup: string;
    phoneFormat: PhoneFormatPreference;
    existingPhones: Set<string>;
  }
): {
  contactsToAdd: Contact[];
  duplicateCount: number;
  invalidCount: number;
} {
  const seen = new Set<string>(options.existingPhones);
  const contactsToAdd: Contact[] = [];
  let duplicateCount = 0;
  let invalidCount = 0;
  const now = new Date().toISOString();

  parsed.rows.forEach((row, index) => {
    const rawPhone = (row[options.phoneCol] ?? '').trim();
    if (!rawPhone) return;

    const norm = normalizePhoneNumber(rawPhone, options.phoneFormat);
    if (!norm.isValid) {
      invalidCount++;
    }

    const dedupeKey = norm.isValid ? norm.normalized : rawPhone;
    if (seen.has(dedupeKey)) {
      duplicateCount++;
      return;
    }
    seen.add(dedupeKey);

    const name =
      options.nameCol >= 0 ? (row[options.nameCol] ?? '').trim() : '';
    const rowGroup =
      options.groupCol >= 0 ? (row[options.groupCol] ?? '').trim() : '';

    contactsToAdd.push({
      id: `cnt_${Date.now()}_${index}_${Math.random().toString(36).slice(2, 7)}`,
      name,
      phone: norm.normalized || rawPhone,
      rawPhone,
      group: rowGroup || options.defaultGroup || 'فایل واردشده',
      carrier: norm.carrier,
      isValid: norm.isValid,
      addedAt: now,
    });
  });

  return { contactsToAdd, duplicateCount, invalidCount };
}

export function extractContactsFromRawText(
  rawText: string,
  defaultGroup: string,
  phoneFormat: PhoneFormatPreference,
  existingPhones: Set<string>
): {
  contactsToAdd: Contact[];
  duplicateCount: number;
  invalidCount: number;
} {
  const lines = rawText
    .split(/\r?\n|[,;،]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const seen = new Set<string>(existingPhones);
  const contactsToAdd: Contact[] = [];
  let duplicateCount = 0;
  let invalidCount = 0;
  const now = new Date().toISOString();

  lines.forEach((line, idx) => {
    const engLine = toEnglishDigits(line);
    const match = engLine.match(/(\+?\d[\d\s\-().]{8,16}\d)/);
    if (!match) {
      return;
    }
    const rawPhone = match[1].trim();
    const norm = normalizePhoneNumber(rawPhone, phoneFormat);
    if (!norm.isValid) {
      invalidCount++;
      return;
    }
    if (seen.has(norm.normalized)) {
      duplicateCount++;
      return;
    }
    seen.add(norm.normalized);

    const remainderName = line
      .replace(match[1], '')
      .replace(/[-–—:|]/g, ' ')
      .trim();

    contactsToAdd.push({
      id: `cnt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 7)}`,
      name: remainderName,
      phone: norm.normalized,
      rawPhone,
      group: defaultGroup || 'ثبت سریع',
      carrier: norm.carrier,
      isValid: true,
      addedAt: now,
    });
  });

  return { contactsToAdd, duplicateCount, invalidCount };
}

function escapeCsvCell(value: string): string {
  const safe = String(value ?? '').replaceAll('"', '""');
  return `"${safe}"`;
}

export function exportContactsToCsv(contacts: Contact[]): void {
  const headers = ['نام', 'شماره تماس', 'گروه', 'اپراتور', 'وضعیت'];
  const rows = contacts.map((c) => [
    escapeCsvCell(c.name || ''),
    escapeCsvCell(c.phone),
    escapeCsvCell(c.group),
    escapeCsvCell(c.carrier),
    escapeCsvCell(c.isValid ? 'معتبر' : 'نامعتبر'),
  ]);
  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadBlob(csvContent, `khatresan-contacts-${Date.now()}.csv`, 'text/csv;charset=utf-8;');
}

export function exportCampaignReportToCsv(campaign: Campaign): void {
  const headers = ['نام', 'شماره تماس', 'گروه', 'وضعیت ارسال', 'متن پیامک', 'توضیحات'];
  const statusMap: Record<string, string> = {
    sent: 'ارسال شده',
    pending: 'در انتظار',
    skipped: 'رد شده',
    failed: 'ناموفق',
  };
  const rows = campaign.recipients.map((r) => [
    escapeCsvCell(r.name || ''),
    escapeCsvCell(r.phone),
    escapeCsvCell(r.group),
    escapeCsvCell(statusMap[r.status] || r.status),
    escapeCsvCell(r.renderedMessage),
    escapeCsvCell(r.errorMessage || ''),
  ]);
  const csvContent =
    '\uFEFF' + [headers.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
  downloadBlob(csvContent, `campaign-report-${campaign.id}.csv`, 'text/csv;charset=utf-8;');
}

function downloadBlob(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
