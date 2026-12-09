export function affiliateNetworkName(hostname: string): string | undefined {
  const networks = {
    'partnerstack.com': 'PartnerStack',
    'impact.com': 'impact.com',
    'impactradius.com': 'impact.com',
    'awin.com': 'Awin',
    'cj.com': 'CJ',
    'rakutenadvertising.com': 'Rakuten Advertising',
    'firstpromoter.com': 'FirstPromoter',
    'rewardful.com': 'Rewardful',
  };
  return Object.entries(networks).find(([domain]) => hostname === domain || hostname.endsWith(`.${domain}`))?.[1];
}

export interface AffiliateSource {
  url: string;
  quote: string;
  serpApiReferenced?: boolean;
}

export interface AffiliateClaim {
  summary: string;
  tags?: string[];
  scope: string | null;
  source: AffiliateSource;
}

export interface AffiliateMinimumPaymentClaim extends AffiliateClaim {
  amount: number | null;
  currency: string | null;
}

export type AffiliateFieldStatus = 'verified' | 'unknown' | 'conflicting';

export interface AffiliateField<T = AffiliateClaim> {
  status: AffiliateFieldStatus;
  claims: T[];
}

export interface AffiliatePolicySnapshot {
  version: 1;
  scannedAt: string;
  provider?: 'serpapi_gemini';
  searchCoverage?: 'partial';
  program: {
    status: 'yes' | 'no' | 'unknown';
    conflicting: boolean;
    claims: AffiliateClaim[];
  };
  commission: AffiliateField;
  minPay: AffiliateField<AffiliateMinimumPaymentClaim>;
  category: AffiliateField;
  paymentMethod: AffiliateField;
  paidTraffic: AffiliateField;
  brandBidding: AffiliateField;
  keyTerms: AffiliateField;
}

interface AffiliateListField {
  status: AffiliateFieldStatus;
  text: string[];
  tags?: string[];
}

export interface AffiliatePolicySummary {
  scannedAt: string;
  program: AffiliatePolicySnapshot['program']['status'];
  programConflicting: boolean;
  category: AffiliateListField;
  paymentMethod: AffiliateListField;
}

// Snapshots saved before the scanner returned tags can still contain recognizable labels.
const LEGACY_CATEGORIES: [string, RegExp][] = [
  ['VPN', /\bVPN\b|mạng riêng ảo/i],
  ['Privacy', /\bprivacy\b|quyền riêng tư/i],
  ['Security', /\bsecurity\b|bảo mật/i],
  ['AI', /\bAI\b|[Tt]rí tuệ nhân tạo/],
  ['Video', /\bvideo\b/i],
  ['Website Builder', /website builder|(?:xây dựng|tạo|thiết kế) (?:trang web|website)/i],
  ['SaaS', /\bSaaS\b|phần mềm dưới dạng dịch vụ/i],
  ['Hosting', /\b(?:web hosting|hosting)\b|lưu trữ (?:website|web)/i],
  ['Domains', /domain registration|đăng ký tên miền|mua tên miền/i],
  ['Finance', /\bfinance\b|tài chính|kế toán/i],
  ['Productivity', /\bproductivity\b|năng suất|quản lý công việc/i],
  ['Education', /\beducation\b|giáo dục|luyện thi|học tiếng/i],
  ['Electronics', /\belectronics\b|điện máy|điện tử/i],
];

const LEGACY_PAYOUT_NAMES: Record<string, string> = {
  paypal: 'PayPal',
  stripe: 'Stripe',
  ach: 'ACH',
  'wire transfer': 'Wire Transfer',
  'bank transfer': 'Bank Transfer',
  'chuyển khoản ngân hàng': 'Bank Transfer',
  'chuyển khoản quốc tế': 'Wire Transfer',
  'direct deposit': 'Direct Deposit',
  payoneer: 'Payoneer',
  wise: 'Wise',
  check: 'Check',
  cheque: 'Check',
  'séc': 'Check',
};

function legacyPaymentTags(summary: string): string[] {
  // Accept a list of method names or an explicit payout statement ending in that list.
  const list = summary.toLowerCase().replace(/^(?:(?:chương trình )?(?:hỗ trợ )?(?:thanh toán|trả|chi trả) hoa hồng qua|phương thức nhận hoa hồng gồm)\s+/u, '')
    .trim().replace(/\.$/, '');
  const parts = list.split(/\s*[,;/]\s*|\s+(?:và|and)\s+/).map((part) => part.trim());
  if (!parts.every((part) => Object.hasOwn(LEGACY_PAYOUT_NAMES, part))) return [];
  return parts.map((part) => LEGACY_PAYOUT_NAMES[part]);
}

export function summarizeAffiliatePolicy(snapshot: AffiliatePolicySnapshot | null): AffiliatePolicySummary | null {
  if (!snapshot) return null;

  const summarize = (field: AffiliateField, legacyTags: (summary: string) => string[]): AffiliateListField => {
    const tags = new Map<string, string>();
    for (const claim of field.claims) {
      const labels = claim.tags ?? (field.status === 'verified' ? legacyTags(claim.summary) : []);
      for (const label of labels) {
        const key = label.toLowerCase();
        if (!tags.has(key)) tags.set(key, label);
      }
    }
    return {
      status: field.status,
      text: field.claims.map(({ summary, scope }) => scope ? `${summary} (${scope})` : summary),
      tags: [...tags.values()],
    };
  };

  return {
    scannedAt: snapshot.scannedAt,
    program: snapshot.program.status,
    programConflicting: snapshot.program.conflicting,
    category: summarize(snapshot.category, (summary) => LEGACY_CATEGORIES.filter(([, pattern]) => pattern.test(summary)).map(([label]) => label)),
    paymentMethod: summarize(snapshot.paymentMethod, legacyPaymentTags),
  };
}
