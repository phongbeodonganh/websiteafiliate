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
}

export interface AffiliatePolicySummary {
  scannedAt: string;
  program: AffiliatePolicySnapshot['program']['status'];
  programConflicting: boolean;
  category: AffiliateListField;
  paymentMethod: AffiliateListField;
}

export function summarizeAffiliatePolicy(snapshot: AffiliatePolicySnapshot | null): AffiliatePolicySummary | null {
  if (!snapshot) return null;

  const summarize = (field: AffiliateField) => ({
    status: field.status,
    text: field.claims.map(({ summary, scope }) => scope ? `${summary} (${scope})` : summary),
  });

  return {
    scannedAt: snapshot.scannedAt,
    program: snapshot.program.status,
    programConflicting: snapshot.program.conflicting,
    category: summarize(snapshot.category),
    paymentMethod: summarize(snapshot.paymentMethod),
  };
}
