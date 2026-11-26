/**
 * Domain list import & parsing utilities for Traffic Intelligence.
 * Supports pasting text, .txt files, .csv files, and .xlsx / .xls Excel files.
 */

import * as XLSX from 'xlsx';

export interface ParsedDomainResult {
  valid: string[];
  invalid: string[];
  duplicates: number;
  totalDetected: number;
}

const COMMON_HEADER_KEYWORDS = new Set([
  'domain',
  'domains',
  'tên miền',
  'ten mien',
  'website',
  'websites',
  'url',
  'urls',
  'site',
  'sites',
  'link',
  'links',
  'host',
  'hostname',
  'ghi chú',
  'ghi_chu',
  'note',
  'notes',
]);

/**
 * Normalizes and extracts domain from a single raw token or cell.
 * Strips protocol, www., ports, paths, queries, fragments, and quotes.
 * Returns clean lowercase domain or null if invalid.
 */
export function extractDomainFromToken(raw: string): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/^["'`]|["'`]$/g, '').trim();
  if (!cleaned) return null;

  const host = cleaned
    .replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')
    .replace(/^www\./i, '')
    .split(/[/?#:]/)[0]
    .trim()
    .toLowerCase();

  // Domain regex: labels must start and end with alphanumeric, separated by dots
  if (/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) {
    return host;
  }
  return null;
}

/**
 * Determines whether a string looks like a CSV / table column header.
 */
function isHeaderToken(token: string): boolean {
  const norm = token.trim().toLowerCase().replace(/^["'`]|["'`]$/g, '');
  return COMMON_HEADER_KEYWORDS.has(norm);
}

/**
 * Parses raw text from paste or file (.txt, .csv) into structured domain lists.
 */
export function parseDomainImportText(input: string): ParsedDomainResult {
  if (!input || !input.trim()) {
    return { valid: [], invalid: [], duplicates: 0, totalDetected: 0 };
  }

  const lines = input.split(/\r?\n/);
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  let duplicates = 0;
  let totalDetected = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Split line by comma, semicolon, tab, or pipe
    const cells = line.split(/[,;\t|]+/).map((c) => c.trim()).filter(Boolean);

    // If first row looks like a header, skip it
    if (i === 0 && cells.some(isHeaderToken)) {
      continue;
    }

    for (const cell of cells) {
      if (!cell) continue;
      // Skip cells that are header keywords even if not in first row
      if (isHeaderToken(cell)) continue;

      totalDetected += 1;
      const domain = extractDomainFromToken(cell);

      if (domain) {
        if (seen.has(domain)) {
          duplicates += 1;
        } else {
          seen.add(domain);
          valid.push(domain);
        }
      } else {
        // Only record as invalid if it doesn't look like common metadata (e.g. number, boolean, date)
        const cellTrimmed = cell.replace(/^["'`]|["'`]$/g, '').trim();
        if (cellTrimmed && !/^\d+$/.test(cellTrimmed) && !/^(true|false)$/i.test(cellTrimmed)) {
          invalid.push(cellTrimmed);
        }
      }
    }
  }

  return {
    valid,
    invalid,
    duplicates,
    totalDetected,
  };
}

/**
 * Parses an Excel (.xlsx, .xls) buffer into a structured domain list.
 */
export function parseExcelArrayBuffer(buffer: ArrayBuffer): ParsedDomainResult {
  try {
    const wb = XLSX.read(buffer, { type: 'array' });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return { valid: [], invalid: [], duplicates: 0, totalDetected: 0 };
    }
    const ws = wb.Sheets[firstSheetName];
    const csvText = XLSX.utils.sheet_to_csv(ws);
    return parseDomainImportText(csvText);
  } catch {
    return { valid: [], invalid: ['Không thể đọc nội dung file Excel'], duplicates: 0, totalDetected: 0 };
  }
}

/**
 * Generates sample CSV content with UTF-8 BOM so Excel opens it with proper encoding.
 */
export function generateDomainTemplateCsv(): string {
  const headers = ['domain', 'ghi_chu'];
  const sampleRows = [
    ['shopee.vn', 'Sàn thương mại điện tử'],
    ['lazada.vn', 'Sàn thương mại điện tử'],
    ['tiki.vn', 'Thương mại điện tử'],
    ['amazon.com', 'Bán lẻ quốc tế'],
    ['dienmayxanh.com', 'Điện máy'],
  ];
  const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escape).join(','),
    ...sampleRows.map((r) => r.map(escape).join(',')),
  ];
  return `\uFEFF${lines.join('\r\n')}`;
}

/**
 * Generates sample Excel (.xlsx) file bytes.
 */
export function generateDomainTemplateXlsx(): Uint8Array {
  const data = [
    ['domain', 'ghi_chu'],
    ['shopee.vn', 'Sàn thương mại điện tử'],
    ['lazada.vn', 'Sàn thương mại điện tử'],
    ['tiki.vn', 'Thương mại điện tử'],
    ['amazon.com', 'Bán lẻ quốc tế'],
    ['dienmayxanh.com', 'Điện máy'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(data);
  ws['!cols'] = [{ wch: 25 }, { wch: 30 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Danh sách Domain');
  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  return new Uint8Array(buffer);
}

/**
 * Filters a list of valid domains against an existing set of tracked domains.
 */
export function partitionDomainsByExisting(
  domains: string[],
  existingDomainSet: Set<string>
): {
  newDomains: string[];
  alreadyTracked: string[];
} {
  const newDomains: string[] = [];
  const alreadyTracked: string[] = [];

  for (const domain of domains) {
    if (existingDomainSet.has(domain.toLowerCase())) {
      alreadyTracked.push(domain);
    } else {
      newDomains.push(domain);
    }
  }

  return { newDomains, alreadyTracked };
}
