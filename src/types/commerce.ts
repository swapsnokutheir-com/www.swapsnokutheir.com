export interface Product {
  id: string;
  sku: string;
  vendor_id: string | null;
  vendor_name?: string | null;
  vendor_rating?: number | null;
  brand_name?: string | null;
  department: 'men' | 'women' | 'kids' | 'lifestyle';
  category: string;
  name: string;
  name_bn: string;
  slug: string;
  description: string;
  description_bn: string;
  fabric: string;
  care_instructions: string;
  price_bdt: number;
  compare_at_bdt: number | null;
  discount_pct: number;
  sizes_json: string;
  colors_json: string;
  stock_qty: number;
  media_key: string;
  images_json: string;
  video_url: string | null;
  size_chart_json: string;
  delivery_info: string;
  featured: number;
  is_new_arrival?: number;
  sales_count?: number;
  avg_rating?: number;
  review_count?: number;
  status: 'active' | 'draft' | 'archived';
}

export interface ProductReview {
  id: string;
  user_name: string;
  rating: number;
  comment: string;
  verified_purchase: number;
  created_at: string;
}

export interface PriceHistoryPoint {
  id: string;
  price_bdt: number;
  compare_at_bdt: number | null;
  note: string;
  note_bn: string;
  recorded_at: string;
}

export interface PriceHistorySummary {
  lowestBdt: number;
  highestBdt: number;
  averageBdt: number;
  launchBdt: number;
  currentBdt: number;
  changePctFromLaunch: number;
  savingsVsPeakBdt: number;
  isAtPeriodLow: boolean;
}

export interface LookBundle {
  id: string;
  title: string;
  title_bn: string;
  subtitle: string;
  product_ids_json: string;
  bundle_discount_pct: number;
  media_key: string;
  products: Product[];
  rawTotalBdt: number;
  bundleTotalBdt: number;
}

export interface CartItem {
  product: Product;
  size: string;
  color: string;
  qty: number;
}

export type UserRole =
  | 'customer'
  | 'vendor'
  | 'affiliate'
  | 'support'
  | 'content_manager'
  | 'sales_manager'
  | 'manager'
  | 'admin'
  | 'managing_director'
  | 'owner';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mfa_enabled: number;
  mfa_verified: number;
  preferred_lang: 'en' | 'bn';
  phone?: string | null;
  phone_verified?: number;
  credit_balance_bdt?: number;
}

export interface TryOnPreview {
  id: string;
  garment_sku: string;
  garment_name: string;
  color_variant: string;
  view_angle: 'front' | 'side';
  result_image_data: string;
  disclaimer: string;
  created_at: string;
}

export interface HeroCampaignSlide {
  id: string;
  slide_type: 'image' | 'video';
  title_en: string;
  title_bn: string;
  subtitle_en: string;
  subtitle_bn: string;
  discount_badge: string | null;
  cta_text_en: string;
  cta_text_bn: string;
  cta_url: string;
  media_key: string;
  media_data_url: string | null;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  active: number;
  created_at?: string;
}

export interface SiteAnnouncement {
  id: string;
  text_en: string;
  text_bn: string;
  link_url: string;
  bg_color: string;
  text_color: string;
  accent_color: string;
  countdown_target: string | null;
  starts_at: string | null;
  ends_at: string | null;
  active: number;
  updated_at?: string;
}

export interface StoreCategory {
  id: string;
  slug: string;
  name_en: string;
  name_bn: string;
  department: string;
  description_en: string;
  description_bn: string;
  media_key: string;
  match_categories_json: string;
  sort_order: number;
  active: number;
}

export interface SiteSeoSettings {
  brand_name_en: string;
  brand_name_bn: string;
  tagline_en: string;
  tagline_bn: string;
  seo_title: string;
  seo_description: string;
  seo_keywords: string;
  canonical_url: string;
  support_phone: string;
  support_email: string;
  whatsapp_number: string;
  flagship_address?: string;
  office_address?: string;
  official_website?: string;
  office_lat?: string;
  office_lng?: string;
  default_lang: 'bn' | 'en';
}

export interface PublicSocialLink {
  id: string;
  platform: string;
  display_name: string;
  handle_or_id: string;
  page_url: string;
  status: string;
}

export interface LeadershipProfile {
  id: string;
  slug: 'chairman' | 'managing-director' | string;
  name: string;
  designation: string;
  direct_phone: string;
  whatsapp_number: string;
  email: string;
  website_url: string;
  office_address: string;
  bio_en: string;
  bio_bn: string;
  photo_data_url: string | null;
  social_links_json: string;
  active: number;
  updated_at?: string;
}

export interface LisaPublicConfig {
  enabled: boolean;
  displayName: string;
  businessHours: string;
  abandonedCartRecoveryEnabled: boolean;
}

export interface LisaAdminSettings {
  id: string;
  enabled: number;
  display_name: string;
  personality: string;
  languages_json: string;
  sales_instructions: string;
  business_hours: string;
  escalation_rules: string;
  knowledge_sources_json: string;
  abandoned_cart_recovery_enabled: number;
  updated_at: string;
}

export interface CustomerInquiry {
  id: string;
  inquiry_type: 'customer' | 'business' | 'lisa_escalation' | 'abandoned_cart' | 'whatsapp';
  name: string;
  phone: string;
  email: string | null;
  company_name: string | null;
  subject: string;
  message: string;
  source_channel: string;
  related_product_id: string | null;
  cart_snapshot_json: string | null;
  status: 'open' | 'in_progress' | 'handover_requested' | 'resolved';
  assigned_to: string | null;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceLineItem {
  productId: string;
  sku: string;
  name: string;
  size: string;
  color: string;
  qty: number;
  unitPriceBdt: number;
  lineTotalBdt: number;
}

export interface InvoiceData {
  invoiceNumber: string;
  orderNumber: string;
  issuedAt: string;
  seller: {
    brandName: string;
    brandNameBn: string;
    address: string;
    supportPhone: string;
    supportEmail: string;
    website: string;
  };
  customer: {
    name: string;
    phone: string;
    email?: string | null;
    shippingAddress: string;
    district: string;
  };
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  items: InvoiceLineItem[];
  subtotalBdt: number;
  discountBdt: number;
  couponCode?: string | null;
  affiliateCode?: string | null;
  voucherCode?: string | null;
  voucherDiscountBdt?: number;
  creditRedeemedBdt: number;
  creditEarnedBdt: number;
  deliveryFeeBdt: number;
  totalBdt: number;
  courierPartner?: string | null;
  trackingCode?: string | null;
}

export interface CreditLedgerEntry {
  id: string;
  entry_type: 'earned_order' | 'redeemed_order' | 'voucher_converted' | 'admin_grant' | 'adjustment';
  amount_bdt: number;
  reference_id: string | null;
  notes: string;
  created_at: string;
}

export interface GiftVoucher {
  id: string;
  code: string;
  amount_bdt: number;
  min_order_bdt: number;
  issued_to_user_id: string | null;
  redeemed_by_user_id: string | null;
  redeemed_order_number: string | null;
  status: 'active' | 'redeemed' | 'expired' | 'revoked';
  expires_at: string | null;
  created_at: string;
}

export interface SmsCampaignLog {
  id: string;
  title: string;
  audience_filter: string;
  message: string;
  total_recipients: number;
  dispatched_count: number;
  queued_count: number;
  failed_count: number;
  gateway_status: string;
  created_by: string;
  created_at: string;
}

export interface CinematicCampaign {
  id: string;
  title_en: string;
  title_bn: string;
  subtitle_en: string;
  subtitle_bn: string;
  eyebrow_en: string;
  eyebrow_bn: string;
  desktop_video_url: string | null;
  mobile_video_url: string | null;
  desktop_poster_url: string;
  mobile_poster_url: string;
  thumbnail_url: string | null;
  cta_primary_label_en: string;
  cta_primary_label_bn: string;
  cta_primary_url: string;
  cta_secondary_label_en: string;
  cta_secondary_label_bn: string;
  cta_secondary_url: string;
  cta_liza_label_en: string;
  cta_liza_label_bn: string;
  linked_target_type: 'all' | 'collection' | 'category' | 'product';
  linked_target_slug: string | null;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  enabled: number;
  impressions_count: number;
  clicks_count: number;
  conversions_count: number;
  attributed_revenue_bdt: number;
  created_at?: string;
  updated_at?: string;
}

export interface MembershipTier {
  id: string;
  code: string;
  name_en: string;
  name_bn: string;
  rank_order: number;
  discount_pct: number;
  benefits_json?: string;
  benefits: string[];
  eligibility_rule_type: 'default_on_register' | 'manual_only' | 'min_spend_bdt';
  min_lifetime_spend_bdt: number;
  upgrade_mode: 'manual_only' | 'configured_threshold';
  validity_days: number | null;
  physical_card_eligible: number;
  card_bg_hex: string;
  card_accent_hex: string;
  card_secondary_hex: string;
  active: number;
  updated_at?: string;
}

export interface DigitalMembershipCard {
  id: string;
  user_id: string;
  member_id: string;
  tier_id: string;
  display_name: string;
  status: 'active' | 'suspended' | 'revoked' | 'expired';
  verification_token: string;
  token_version: number;
  lifetime_spend_bdt: number;
  member_since: string;
  expires_at: string | null;
  revoked_at?: string | null;
  revocation_reason?: string | null;
  tier_code: string;
  tier_name_en: string;
  tier_name_bn: string;
  tier_rank_order: number;
  tier_discount_pct: number;
  tier_benefits: string[];
  tier_physical_card_eligible: number;
  tier_card_bg_hex: string;
  tier_card_accent_hex: string;
  tier_card_secondary_hex: string;
  email?: string;
  phone?: string | null;
}

export interface PhysicalSmartCard {
  id: string;
  membership_id: string;
  card_material: 'pvc' | 'metal' | 'nfc_smart';
  card_status: 'requested' | 'in_production' | 'dispatched' | 'active' | 'deactivated' | 'lost_replaced';
  card_last4: string;
  shipping_address: string | null;
  courier_tracking: string | null;
  is_future_capability_order: number;
  activated_at: string | null;
  deactivated_at: string | null;
  created_at: string;
  updated_at: string;
  member_id?: string;
  display_name?: string;
  tier_name_en?: string;
}

export interface MembershipVerificationResult {
  valid: boolean;
  outcome: 'verified' | 'invalid' | 'revoked' | 'suspended' | 'expired';
  verifiedAt: string;
  member?: {
    memberId: string;
    displayName: string;
    tierCode: string;
    tierNameEn: string;
    tierNameBn: string;
    status: string;
    memberSince: string;
    expiresAt: string | null;
    cardBgHex: string;
    cardAccentHex: string;
    cardSecondaryHex: string;
    benefits: string[];
  };
  message: string;
}

export interface MembershipVerificationLog {
  id: string;
  membership_id: string | null;
  member_id: string | null;
  token_prefix: string | null;
  outcome: 'verified' | 'invalid' | 'revoked' | 'suspended' | 'expired';
  verifier_ip: string | null;
  verifier_agent: string | null;
  verified_at: string;
}

export interface PipelineDispatchedEvent {
  id: string;
  eventType: string;
  source: string;
  target: string;
  status: 'acknowledged' | 'delivered' | 'queued' | 'failed';
  payload: Record<string, unknown>;
  response?: Record<string, unknown>;
  latencyMs: number;
  createdAt: string;
}

export interface PipelineDiagnosticReport {
  connectionStatus: 'Connected' | 'Disconnected' | 'Error';
  ok: boolean;
  checkedAt: string;
  latencyMs: number;
  error?: string;
  bridge: {
    project: string;
    platform: string;
    brandBn: string;
    domain: string;
    bridgeWidgetUrl: string;
    allowedPipelineOrigins: string[];
    pipelineMode: string;
    visibility: string;
    bridgeVersion: string;
    apiPrefix: string;
    authStrategy: string;
    multiCloud: {
      googleCloud: {
        provider: string;
        geminiKeyConfigured: boolean;
        status: string;
        models: Record<string, string>;
        liveWsPath: string;
        backupAgentReady: boolean;
      };
      firebase: {
        provider: string;
        configured: boolean;
        status: string;
        projectId: string;
        firestoreDatabaseId: string;
        rulesConfigured: boolean;
      };
      cloudflare: {
        provider: string;
        workerConfigured: boolean;
        d1RestConfigured: boolean;
        r2MediaBucketConfigured: boolean;
        r2PublicUrl: string | null;
        status: string;
      };
      vercel: {
        provider: string;
        configured: boolean;
        activeRuntime: boolean;
        domain: string;
        status: string;
      };
      lizaSalesContinuity: {
        primaryLiveVoice: string;
        backupSalesAgent: string;
        status: string;
      };
    };
  };
  events: PipelineDispatchedEvent[];
}

