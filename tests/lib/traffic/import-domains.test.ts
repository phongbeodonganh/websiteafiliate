import { describe, expect, it } from 'vitest';
import {
  extractDomainFromToken,
  generateDomainTemplateCsv,
  generateDomainTemplateXlsx,
  parseDomainImportText,
  parseExcelArrayBuffer,
  partitionDomainsByExisting,
} from '@/lib/traffic/import-domains';

describe('extractDomainFromToken', () => {
  it('extracts bare domain', () => {
    expect(extractDomainFromToken('google.com')).toBe('google.com');
  });

  it('strips https, http, www', () => {
    expect(extractDomainFromToken('https://www.example.com')).toBe('example.com');
    expect(extractDomainFromToken('http://sub.domain.co.uk')).toBe('sub.domain.co.uk');
  });

  it('strips path, query, hash, port', () => {
    expect(extractDomainFromToken('https://shopee.vn/product/123?ref=test#section')).toBe('shopee.vn');
    expect(extractDomainFromToken('example.org:8080/path')).toBe('example.org');
  });

  it('strips surrounding quotes', () => {
    expect(extractDomainFromToken('"tiki.vn"')).toBe('tiki.vn');
    expect(extractDomainFromToken("'lazada.vn'")).toBe('lazada.vn');
  });

  it('returns null for invalid domains', () => {
    expect(extractDomainFromToken('')).toBeNull();
    expect(extractDomainFromToken('not a domain')).toBeNull();
    expect(extractDomainFromToken('justwords')).toBeNull();
    expect(extractDomainFromToken('http://')).toBeNull();
    expect(extractDomainFromToken('...')).toBeNull();
  });
});

describe('parseDomainImportText', () => {
  it('parses multiline text input', () => {
    const input = `
      shopee.vn
      https://lazada.vn/flash-sale
      tiki.vn
    `;
    const res = parseDomainImportText(input);
    expect(res.valid).toEqual(['shopee.vn', 'lazada.vn', 'tiki.vn']);
    expect(res.invalid).toEqual([]);
    expect(res.duplicates).toBe(0);
  });

  it('parses comma, semicolon, and tab separated values', () => {
    const input = 'amazon.com, ebay.com; etsy.com\twalmart.com';
    const res = parseDomainImportText(input);
    expect(res.valid).toEqual(['amazon.com', 'ebay.com', 'etsy.com', 'walmart.com']);
  });

  it('removes duplicate domains within the input and tracks duplicate count', () => {
    const input = `
      google.com
      https://google.com/search
      WWW.GOOGLE.COM
      bing.com
    `;
    const res = parseDomainImportText(input);
    expect(res.valid).toEqual(['google.com', 'bing.com']);
    expect(res.duplicates).toBe(2);
  });

  it('skips CSV headers automatically', () => {
    const csv = `Domain,Category,Rank
shopee.vn,Ecommerce,1
lazada.vn,Ecommerce,2
tiki.vn,Ecommerce,3`;
    const res = parseDomainImportText(csv);
    expect(res.valid).toEqual(['shopee.vn', 'lazada.vn', 'tiki.vn']);
    expect(res.valid).not.toContain('domain');
  });

  it('records invalid non-numeric entries in invalid list', () => {
    const input = `
      valid-domain.com
      invalid_domain_with_underscores
      another..bad..domain
    `;
    const res = parseDomainImportText(input);
    expect(res.valid).toEqual(['valid-domain.com']);
    expect(res.invalid).toContain('invalid_domain_with_underscores');
    expect(res.invalid).toContain('another..bad..domain');
  });
});

describe('partitionDomainsByExisting', () => {
  it('partitions domains into new and already tracked', () => {
    const input = ['shopee.vn', 'lazada.vn', 'tiki.vn'];
    const existing = new Set(['lazada.vn', 'amazon.com']);

    const { newDomains, alreadyTracked } = partitionDomainsByExisting(input, existing);
    expect(newDomains).toEqual(['shopee.vn', 'tiki.vn']);
    expect(alreadyTracked).toEqual(['lazada.vn']);
  });
});

describe('generateDomainTemplateCsv and generateDomainTemplateXlsx', () => {
  it('generates valid CSV template with UTF-8 BOM', () => {
    const csv = generateDomainTemplateCsv();
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"domain"');
    expect(csv).toContain('"shopee.vn"');
  });

  it('generates valid XLSX template that roundtrips through parseExcelArrayBuffer', () => {
    const bytes = generateDomainTemplateXlsx();
    expect(bytes.byteLength).toBeGreaterThan(100);

    const parsed = parseExcelArrayBuffer(bytes.buffer as ArrayBuffer);
    expect(parsed.valid).toContain('shopee.vn');
    expect(parsed.valid).toContain('lazada.vn');
    expect(parsed.valid).toContain('tiki.vn');
    expect(parsed.valid).toContain('amazon.com');
    expect(parsed.valid).not.toContain('domain');
  });
});
