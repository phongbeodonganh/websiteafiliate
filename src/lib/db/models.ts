import mongoose, { Schema, Document, Model } from 'mongoose';
import { parseCommissionRate, parseCookieDays } from '@/lib/utils';
import { ARTICLE_CONTENT_TYPES, type ArticleContentType } from '@/lib/article-content-types';
import { normalizeAffiliateUrl } from '@/lib/affiliate-url';
import type { AffiliatePolicySnapshot } from '@/types/traffic/affiliate-policy';

// 1. User
export interface IUser extends Document {
  username: string;
  password_hash: string;
  role: 'admin' | 'editor' | 'author';
  name?: string;
  status: 'active' | 'inactive';
  avatar?: string;
  created_at: Date;
}

const UserSchema = new Schema<IUser>({
  username: { type: String, required: true, unique: true },
  password_hash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'editor', 'author'], default: 'author' },
  name: { type: String },
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  avatar: { type: String },
  created_at: { type: Date, default: Date.now }
});

// 2. Category (Level 1)
export interface ICategory extends Document {
  name: string;
  slug: string;
  description?: string;
  meta_title?: string;
  meta_description?: string;
  created_at: Date;
}

const CategorySchema = new Schema<ICategory>({
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  description: { type: String },
  meta_title: { type: String },
  meta_description: { type: String },
  created_at: { type: Date, default: Date.now }
});

// 3. SubCategory (Level 2)
export interface ISubCategory extends Document {
  category_id: mongoose.Types.ObjectId;
  name: string;
  slug: string;
  description?: string;
  meta_title?: string;
  meta_description?: string;
  created_at: Date;
}

const SubCategorySchema = new Schema<ISubCategory>({
  category_id: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
  name: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  description: { type: String },
  meta_title: { type: String },
  meta_description: { type: String },
  created_at: { type: Date, default: Date.now }
});

// 4. AffiliateLink
export interface IAffiliateLink extends Document {
  name: string;
  description?: string;
  base_url: string;
  normalized_base_url?: string;
  product_url?: string;
  commission?: string;
  commission_rate?: number;
  cookie?: string;
  cookie_days?: number;
  is_top_pick: boolean;
  status: 'active' | 'inactive' | 'blacklisted';
  click_count: number;
  created_at: Date;
}

const AffiliateLinkSchema = new Schema<IAffiliateLink>({
  name: { type: String, required: true },
  description: { type: String, default: '', maxlength: 300 },
  base_url: { type: String, required: true, trim: true },
  normalized_base_url: { type: String },
  product_url: { type: String, default: '' },
  commission: { type: String },
  commission_rate: { type: Number, default: 0 },
  cookie: { type: String },
  cookie_days: { type: Number, default: 0 },
  is_top_pick: { type: Boolean, default: false },
  status: { type: String, enum: ['active', 'inactive', 'blacklisted'], default: 'active' },
  click_count: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
});

// New writes always receive a canonical identity. The partial unique index is
// safe to add while legacy documents are still missing this field; the CMS API
// separately checks those legacy rows until they are naturally updated.
AffiliateLinkSchema.pre('validate', function () {
  const normalizedUrl = normalizeAffiliateUrl(this.base_url);
  if (!normalizedUrl) {
    this.invalidate('base_url', 'Affiliate tracking URL must be a non-empty HTTP or HTTPS URL.');
    return;
  }
  this.normalized_base_url = normalizedUrl;
});

AffiliateLinkSchema.index(
  { normalized_base_url: 1 },
  {
    unique: true,
    partialFilterExpression: { normalized_base_url: { $type: 'string' } },
    name: 'affiliate_tracking_url_unique',
  }
);

// 4.5 Blacklist
export interface IBlacklist extends Document {
  project_name?: string;
  website_url: string;
  extracted_domain: string;
  match_type: 'domain' | 'exact_url';
  reason: string;
  blocked_countries?: string[];
  status: 'active' | 'inactive';
  created_by?: mongoose.Types.ObjectId;
  created_at: Date;
}

const BlacklistSchema = new Schema<IBlacklist>({
  project_name: { type: String },
  website_url: { type: String, required: true },
  extracted_domain: { type: String, required: true, index: true },
  match_type: { type: String, enum: ['domain', 'exact_url'], default: 'domain' },
  reason: { type: String, required: true },
  blocked_countries: [{ type: String }],
  status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  created_by: { type: Schema.Types.ObjectId, ref: 'User' },
  created_at: { type: Date, default: Date.now }
});

// D-16: Compound index for the domain-indexed blacklist query pattern
// { extracted_domain: 1, status: 1 } used by checkUrlAgainstBlacklist.
BlacklistSchema.index({ extracted_domain: 1, status: 1 });

// 5. Article
export interface IArticle extends Document {
  content_type?: ArticleContentType;
  author_id: mongoose.Types.ObjectId;
  category_id?: mongoose.Types.ObjectId;
  sub_category_id?: mongoose.Types.ObjectId;
  title: string;
  slug: string;
  excerpt?: string;
  content: string;
  status: 'generating' | 'draft' | 'published' | 'failed';
  is_featured: boolean;
  view_count: number;
  revenue: number;
  meta_title?: string;
  meta_description?: string;
  thumbnail_url?: string;
  focus_keyword?: string;
  key_takeaways?: string[];
  entities?: string[];
  faq_schema?: { question: string; answer: string }[];
  affiliate_placements?: { affiliate_link_id: mongoose.Types.ObjectId; position_label: string }[];
  published_at?: Date;
  created_at: Date;
  updated_at: Date;
}

const ArticleSchema = new Schema<IArticle>({
  content_type: { type: String, enum: ARTICLE_CONTENT_TYPES.map((type) => type.value) },
  author_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  category_id: { type: Schema.Types.ObjectId, ref: 'Category' },
  sub_category_id: { type: Schema.Types.ObjectId, ref: 'SubCategory' },
  title: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  excerpt: { type: String },
  content: { type: String, required: true },
  status: { type: String, enum: ['generating', 'draft', 'published', 'failed'], default: 'draft' },
  is_featured: { type: Boolean, default: false },
  view_count: { type: Number, default: 0 },
  revenue: { type: Number, default: 0 },
  meta_title: { type: String },
  meta_description: { type: String },
  thumbnail_url: { type: String },
  focus_keyword: { type: String },
  key_takeaways: [{ type: String }],
  entities: [{ type: String }],
  faq_schema: [
    {
      question: { type: String },
      answer: { type: String },
    },
  ],
  affiliate_placements: [
    {
      affiliate_link_id: { type: Schema.Types.ObjectId, ref: 'AffiliateLink' },
      position_label: { type: String, default: 'top_cta' },
    },
  ],
  published_at: { type: Date },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

// 6. ArticleAffiliateRelation
export interface IArticleAffiliateRelation extends Document {
  article_id: mongoose.Types.ObjectId;
  affiliate_link_id: mongoose.Types.ObjectId;
  position_label: string;
}

const ArticleAffiliateRelationSchema = new Schema<IArticleAffiliateRelation>({
  article_id: { type: Schema.Types.ObjectId, ref: 'Article', required: true },
  affiliate_link_id: { type: Schema.Types.ObjectId, ref: 'AffiliateLink', required: true },
  position_label: { type: String, default: 'top_cta' }
});

// 7. ClickLog
export interface IClickLog extends Document {
  article_id?: mongoose.Types.ObjectId;
  affiliate_link_id?: mongoose.Types.ObjectId;
  ip_address?: string;
  clicked_at: Date;
}

const ClickLogSchema = new Schema<IClickLog>({
  article_id: { type: Schema.Types.ObjectId, ref: 'Article' },
  affiliate_link_id: { type: Schema.Types.ObjectId, ref: 'AffiliateLink' },
  ip_address: { type: String },
  clicked_at: { type: Date, default: Date.now }
});

// 8. Subscriber
export interface ISubscriber extends Document {
  email: string;
  subscribed_at: Date;
  status?: 'pending' | 'active' | 'unsubscribed';
  confirmation_sent_at?: Date;
  confirmation_expires_at?: Date;
  confirmed_at?: Date;
  unsubscribed_at?: Date;
  email_status?: 'sent' | 'opened';
  last_email_id?: string;
  opened_at?: Date;
  last_digest_at?: Date;
  last_digest_key?: string;
}

const SubscriberSchema = new Schema<ISubscriber>({
  email: { type: String, required: true, unique: true },
  subscribed_at: { type: Date, default: Date.now },
  status: { type: String, enum: ['pending', 'active', 'unsubscribed'], default: 'pending', index: true },
  confirmation_sent_at: { type: Date },
  confirmation_expires_at: { type: Date },
  confirmed_at: { type: Date },
  unsubscribed_at: { type: Date },
  email_status: { type: String, enum: ['sent', 'opened'], default: 'sent' },
  last_email_id: { type: String },
  opened_at: { type: Date },
  last_digest_at: { type: Date },
  last_digest_key: { type: String, index: true },
});

// 9. Setting
export interface ISetting extends Document {
  site_title?: string;
  metaDescription?: string;
  focusKeywords?: string;
  canonicalUrl?: string;
  hreflang?: string;
  geoTarget?: string;
  businessName?: string;
  businessAddress?: string;
  businessPhone?: string;
  ogImageUrl?: string;
  schemaJsonld?: string;
  headScripts?: string;
  googleAnalyticsId?: string;
  googleSiteVerification?: string;
  primary_color?: string;
  accent_color?: string;
  theme_mode?: string;
  font_family?: string;
  logo_url?: string;
  favicon_url?: string;
  banner_text?: string;
  footer_text?: string;
  custom_css?: string;
  // D-07 (plan 06): per-user Gemini API Key secondary source. Optional so the
  // settings singleton can exist without it; env GEMINI_API_KEY stays primary.
  // Never returned raw by GET /api/v1/cms/settings — masked hint only.
  gemini_api_key?: string;
  // Traffic tab credentials (Phase 06 / TRF-01). Optional; DB is primary and
  // env (TABAPI_KEY, SERPAPI_KEY, WHOIS_API_KEY, SE_RANKING_API_KEY,
  // TRUSTPILOT_SCRAPER_URL, TRAFFIC_MONTHS) is the fallback. Never returned
  // raw by GET /api/v1/cms/traffic/config — masked hint only.
  traffic_tabapi_key?: string;
  traffic_serpapi_key?: string;
  traffic_whois_api_key?: string;
  traffic_seranking_api_key?: string;
  traffic_trustpilot_scraper_url?: string;
  traffic_months?: number;
  geo_latitude?: number;
  geo_longitude?: number;
  geo_region_name?: string;
  geo_placename?: string;
  updated_at: Date;
}

const SettingSchema = new Schema<ISetting>({
  site_title: { type: String, default: 'AIDEALSUK' },
  metaDescription: { type: String },
  focusKeywords: { type: String },
  canonicalUrl: { type: String },
  hreflang: { type: String, default: 'en-US' },
  geoTarget: { type: String, default: 'GLOBAL' },
  businessName: { type: String },
  businessAddress: { type: String },
  businessPhone: { type: String },
  ogImageUrl: { type: String },
  schemaJsonld: { type: String },
  headScripts: { type: String },
  googleAnalyticsId: { type: String },
  googleSiteVerification: { type: String },
  primary_color: { type: String, default: '#0f172a' },
  accent_color: { type: String, default: '#f59e0b' },
  theme_mode: { type: String, default: 'dark' },
  font_family: { type: String, default: 'Inter' },
  logo_url: { type: String },
  favicon_url: { type: String },
  banner_text: { type: String },
  footer_text: { type: String },
  custom_css: { type: String },
  // D-07 (plan 06): optional Gemini API Key. Written by the admin-only
  // settings PUT; read by GET only as a masked hint (last 4 chars). Consumed
  // as the final fallback in the Gemini key precedence chain after
  // request userApiKey and env GEMINI_API_KEY.
  gemini_api_key: { type: String },
  // Phase 06 / TRF-01: traffic credentials (see interface comment above).
  // Written by the admin-only traffic/config PUT (empty string clears);
  // read only as masked hints by GET. traffic_months defaults to 3.
  traffic_tabapi_key: { type: String },
  traffic_serpapi_key: { type: String },
  traffic_whois_api_key: { type: String },
  traffic_seranking_api_key: { type: String },
  traffic_trustpilot_scraper_url: { type: String },
  traffic_months: { type: Number, default: 3 },
  geo_latitude: { type: Number, default: 40.7128 },
  geo_longitude: { type: Number, default: -74.0060 },
  geo_region_name: { type: String, default: 'US-NY' },
  geo_placename: { type: String, default: 'New York' },
  updated_at: { type: Date, default: Date.now }
});

// 10. InsightsCache (cached GA4 / GSC report payloads, avoids hitting Google API quotas on every dashboard load)
export interface IInsightsCache extends Document {
  key: string;
  data: any;
  fetchedAt: Date;
}

const InsightsCacheSchema = new Schema<IInsightsCache>({
  key: { type: String, required: true, unique: true },
  data: { type: Schema.Types.Mixed },
  fetchedAt: { type: Date, default: Date.now },
});

// 11. TrafficDomain (Phase 06 / TRF-02, TRF-03): persistent traffic-web domain
// reports. `report` is the raw snake_case TabAPI TrafficResponse passed through
// unshaped (Schema.Types.Mixed). Unique index on `domain` makes "Thêm & chạy"
// (POST /cms/traffic/domains) an upsert: a duplicate domain updates the row
// instead of duplicating it.
export interface ITrafficDomain extends Document {
  domain: string;
  report: unknown;
  affiliatePolicy?: AffiliatePolicySnapshot | null;
  affiliateScanRevision?: number;
  lastFetchedAt: Date | null;
  lastError: { code: string; message: string } | null;
  // Screening workflow (A6): Chưa xét / Đang xét / Chọn / Loại + short note.
  workStatus: 'chua_xet' | 'dang_xet' | 'chon' | 'loai';
  workNote: string;
  createdAt: Date;
  updatedAt: Date;
}

const TrafficDomainSchema = new Schema<ITrafficDomain>(
  {
    domain: { type: String, required: true, lowercase: true, trim: true, unique: true },
    report: { type: Schema.Types.Mixed },
    affiliatePolicy: { type: Schema.Types.Mixed, default: null },
    affiliateScanRevision: { type: Number, default: 0 },
    lastFetchedAt: { type: Date, default: null },
    lastError: {
      type: new Schema(
        { code: { type: String }, message: { type: String } },
        { _id: false }
      ),
      default: null,
    },
    workStatus: {
      type: String,
      enum: ['chua_xet', 'dang_xet', 'chon', 'loai'],
      default: 'chua_xet',
    },
    workNote: { type: String, default: '' },
  },
  { timestamps: true }
);

// Model Exports (preventing overwrite model errors in Next.js hot reload)
export const UserModel: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
export const CategoryModel: Model<ICategory> = mongoose.models.Category || mongoose.model<ICategory>('Category', CategorySchema);
export const SubCategoryModel: Model<ISubCategory> = mongoose.models.SubCategory || mongoose.model<ISubCategory>('SubCategory', SubCategorySchema);
export const AffiliateLinkModel: Model<IAffiliateLink> = mongoose.models.AffiliateLink || mongoose.model<IAffiliateLink>('AffiliateLink', AffiliateLinkSchema);
export const BlacklistModel: Model<IBlacklist> = mongoose.models.Blacklist || mongoose.model<IBlacklist>('Blacklist', BlacklistSchema);
export const ArticleModel: Model<IArticle> = mongoose.models.Article || mongoose.model<IArticle>('Article', ArticleSchema);
export const ArticleAffiliateRelationModel: Model<IArticleAffiliateRelation> = mongoose.models.ArticleAffiliateRelation || mongoose.model<IArticleAffiliateRelation>('ArticleAffiliateRelation', ArticleAffiliateRelationSchema);
export const ClickLogModel: Model<IClickLog> = mongoose.models.ClickLog || mongoose.model<IClickLog>('ClickLog', ClickLogSchema);
export const SubscriberModel: Model<ISubscriber> = mongoose.models.Subscriber || mongoose.model<ISubscriber>('Subscriber', SubscriberSchema);
export const SettingModel: Model<ISetting> = mongoose.models.Setting || mongoose.model<ISetting>('Setting', SettingSchema);
export const InsightsCacheModel: Model<IInsightsCache> = mongoose.models.InsightsCache || mongoose.model<IInsightsCache>('InsightsCache', InsightsCacheSchema);
export const TrafficDomainModel: Model<ITrafficDomain> = mongoose.models.TrafficDomain || mongoose.model<ITrafficDomain>('TrafficDomain', TrafficDomainSchema);

export async function syncAffiliateNumericFields() {
  try {
    // Step 1: Aggregate real click counts from ClickLog for every affiliate link
    const clickCounts: { _id: mongoose.Types.ObjectId; count: number }[] =
      await ClickLogModel.aggregate([
        { $match: { affiliate_link_id: { $exists: true, $ne: null } } },
        { $group: { _id: '$affiliate_link_id', count: { $sum: 1 } } },
      ]);

    // Build a map for O(1) lookup: affiliateLinkId -> realCount
    const countMap = new Map<string, number>(
      clickCounts.map(({ _id, count }) => [_id.toString(), count])
    );

    // Step 2: Update every AffiliateLink in bulk
    const allLinks = await AffiliateLinkModel.find({}, '_id commission cookie click_count commission_rate cookie_days');

    const bulkOps = allLinks.flatMap((link) => {
      const realCount = countMap.get(link._id.toString()) ?? link.click_count ?? 0;
      const commissionRate = parseCommissionRate(link.commission);
      const cookieDays = parseCookieDays(link.cookie);
      const setDoc: Record<string, number> = {};

      if (link.click_count !== realCount) setDoc.click_count = realCount;
      if (link.commission_rate !== commissionRate) setDoc.commission_rate = commissionRate;
      if (link.cookie_days !== cookieDays) setDoc.cookie_days = cookieDays;
      if (Object.keys(setDoc).length === 0) return [];

      return [{
        updateOne: {
          filter: { _id: link._id },
          update: { $set: setDoc },
        },
      }];
    });

    if (bulkOps.length > 0) {
      await AffiliateLinkModel.bulkWrite(bulkOps, { ordered: false });
    }
  } catch (err) {
    console.error('Error syncing affiliate numeric fields:', err);
  }
}
