-- SWAPNO KUTHEIR (স্বপ্নকুঠির) / Astra Autonomous Fashion Marketplace Schema (SQLite & Cloudflare D1 Compatible)
-- Migration: 0001_init.sql

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('customer', 'vendor', 'affiliate', 'support', 'content_manager', 'sales_manager', 'manager', 'admin', 'managing_director', 'owner')) DEFAULT 'customer',
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  preferred_lang TEXT NOT NULL CHECK (preferred_lang IN ('en', 'bn')) DEFAULT 'bn',
  phone TEXT,
  phone_verified INTEGER NOT NULL DEFAULT 0,
  credit_balance_bdt INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mfa_verified INTEGER NOT NULL DEFAULT 0,
  mfa_challenge_code TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS vendors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL,
  trade_license TEXT NOT NULL,
  contact_phone TEXT NOT NULL,
  district TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'suspended')) DEFAULT 'pending',
  selling_active INTEGER NOT NULL DEFAULT 0,
  settlement_active INTEGER NOT NULL DEFAULT 0,
  commission_rate REAL NOT NULL DEFAULT 0.12,
  rating REAL NOT NULL DEFAULT 0,
  settlement_balance_bdt INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL UNIQUE,
  vendor_id TEXT REFERENCES vendors(id) ON DELETE SET NULL,
  brand_name TEXT DEFAULT 'Swapno Kutheir Atelier',
  department TEXT NOT NULL CHECK (department IN ('men', 'women', 'kids', 'lifestyle')) DEFAULT 'men',
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  description_bn TEXT NOT NULL,
  fabric TEXT NOT NULL,
  care_instructions TEXT NOT NULL,
  price_bdt INTEGER NOT NULL,
  compare_at_bdt INTEGER,
  discount_pct INTEGER NOT NULL DEFAULT 0,
  sizes_json TEXT NOT NULL,
  colors_json TEXT NOT NULL,
  stock_qty INTEGER NOT NULL DEFAULT 0,
  media_key TEXT NOT NULL,
  images_json TEXT NOT NULL,
  video_url TEXT,
  size_chart_json TEXT NOT NULL,
  delivery_info TEXT NOT NULL,
  featured INTEGER NOT NULL DEFAULT 0,
  is_new_arrival INTEGER NOT NULL DEFAULT 1,
  sales_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('active', 'draft', 'archived')) DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  user_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  verified_purchase INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS look_bundles (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  subtitle TEXT NOT NULL,
  product_ids_json TEXT NOT NULL,
  bundle_discount_pct INTEGER NOT NULL DEFAULT 10,
  media_key TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS affiliates (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'suspended')) DEFAULT 'pending',
  commission_rate REAL NOT NULL DEFAULT 0.06,
  total_clicks INTEGER NOT NULL DEFAULT 0,
  total_sales_bdt INTEGER NOT NULL DEFAULT 0,
  earned_commission_bdt INTEGER NOT NULL DEFAULT 0,
  paid_commission_bdt INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coupons (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL,
  discount_type TEXT NOT NULL CHECK (discount_type IN ('percentage', 'fixed_bdt')) DEFAULT 'percentage',
  discount_value INTEGER NOT NULL,
  min_order_bdt INTEGER NOT NULL DEFAULT 0,
  max_uses INTEGER NOT NULL DEFAULT 500,
  used_count INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  shipping_address TEXT NOT NULL,
  district TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cod', 'sslcommerz_pending', 'bkash_pending', 'nagad_pending')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('pending', 'awaiting_webhook', 'verified', 'refunded')) DEFAULT 'pending',
  order_status TEXT NOT NULL CHECK (order_status IN ('confirmed', 'packed', 'shipped', 'delivered', 'cancelled')) DEFAULT 'confirmed',
  subtotal_bdt INTEGER NOT NULL,
  discount_bdt INTEGER NOT NULL DEFAULT 0,
  delivery_fee_bdt INTEGER NOT NULL,
  total_bdt INTEGER NOT NULL,
  affiliate_code TEXT,
  coupon_code TEXT,
  voucher_code TEXT,
  credit_redeemed_bdt INTEGER NOT NULL DEFAULT 0,
  credit_earned_bdt INTEGER NOT NULL DEFAULT 0,
  courier_partner TEXT,
  tracking_code TEXT,
  items_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS affiliate_payouts (
  id TEXT PRIMARY KEY,
  affiliate_id TEXT NOT NULL REFERENCES affiliates(id) ON DELETE CASCADE,
  amount_bdt INTEGER NOT NULL,
  method TEXT NOT NULL,
  account_ref TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested', 'approved', 'paid', 'rejected')) DEFAULT 'requested',
  approved_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS try_on_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  session_key TEXT NOT NULL,
  garment_sku TEXT NOT NULL,
  garment_name TEXT NOT NULL,
  color_variant TEXT NOT NULL,
  view_angle TEXT NOT NULL CHECK (view_angle IN ('front', 'side')),
  consent_granted INTEGER NOT NULL CHECK (consent_granted = 1),
  result_image_data TEXT NOT NULL,
  disclaimer TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS astra_plans (
  id TEXT PRIMARY KEY,
  instruction TEXT NOT NULL,
  specialist_agent TEXT NOT NULL,
  plan_json TEXT NOT NULL,
  risk_level TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high')),
  requires_approval INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL CHECK (status IN ('planned', 'awaiting_approval', 'executed', 'rejected', 'failed')) DEFAULT 'awaiting_approval',
  execution_result_json TEXT,
  created_by TEXT NOT NULL REFERENCES users(id),
  approved_by TEXT REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_id TEXT,
  actor_role TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details_json TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS integration_registry (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('configured', 'requires_credentials', 'standby')) DEFAULT 'requires_credentials',
  endpoint_version TEXT NOT NULL,
  config_summary TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS background_jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL,
  schedule_cron TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('scheduled', 'running', 'completed', 'failed')) DEFAULT 'scheduled',
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  last_run_at TEXT,
  payload_json TEXT,
  last_error TEXT
);

CREATE TABLE IF NOT EXISTS social_channels (
  id TEXT PRIMARY KEY,
  platform TEXT NOT NULL,
  display_name TEXT NOT NULL,
  handle_or_id TEXT NOT NULL,
  page_url TEXT,
  brand_tone TEXT NOT NULL,
  auto_reply_enabled INTEGER NOT NULL DEFAULT 0,
  auto_reply_template TEXT,
  webhook_path TEXT NOT NULL,
  custom_metadata_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'configured', 'awaiting_credentials', 'paused')) DEFAULT 'awaiting_credentials',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS content_drafts (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
  lang TEXT NOT NULL CHECK (lang IN ('en', 'bn', 'bilingual')) DEFAULT 'bilingual',
  title TEXT NOT NULL,
  caption TEXT NOT NULL,
  hashtags TEXT,
  cta TEXT,
  visual_brief TEXT,
  media_key TEXT,
  media_data_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('draft', 'approved', 'queued_awaiting_provider', 'published')) DEFAULT 'draft',
  external_post_id TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accounting_entries (
  id TEXT PRIMARY KEY,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('sale', 'cogs', 'delivery_cost', 'affiliate_commission', 'vendor_settlement', 'marketing_spend', 'operating_expense', 'adjustment')),
  direction TEXT NOT NULL CHECK (direction IN ('credit', 'debit')),
  amount_bdt INTEGER NOT NULL,
  reference_id TEXT,
  account_category TEXT NOT NULL,
  counterparty TEXT,
  notes TEXT NOT NULL,
  recorded_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS communication_logs (
  id TEXT PRIMARY KEY,
  channel TEXT NOT NULL CHECK (channel IN ('voice_call', 'whatsapp', 'facebook_messenger', 'instagram_dm')),
  direction TEXT NOT NULL CHECK (direction IN ('outbound', 'inbound')),
  recipient_or_sender TEXT NOT NULL,
  customer_name TEXT,
  order_number TEXT,
  lang TEXT NOT NULL DEFAULT 'bn',
  message_or_script TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  provider_status TEXT NOT NULL CHECK (provider_status IN ('dispatched_live', 'queued_awaiting_provider', 'received_webhook', 'completed', 'failed')),
  provider_message_sid TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS product_price_history (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  price_bdt INTEGER NOT NULL,
  compare_at_bdt INTEGER,
  note TEXT NOT NULL,
  note_bn TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hero_campaigns (
  id TEXT PRIMARY KEY,
  slide_type TEXT NOT NULL CHECK (slide_type IN ('image', 'video')) DEFAULT 'image',
  title_en TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  subtitle_en TEXT NOT NULL,
  subtitle_bn TEXT NOT NULL,
  discount_badge TEXT,
  cta_text_en TEXT NOT NULL,
  cta_text_bn TEXT NOT NULL,
  cta_url TEXT NOT NULL DEFAULT '/shop',
  media_key TEXT NOT NULL DEFAULT 'hero_editorial',
  media_data_url TEXT,
  starts_at TEXT,
  ends_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_announcements (
  id TEXT PRIMARY KEY,
  text_en TEXT NOT NULL,
  text_bn TEXT NOT NULL,
  link_url TEXT NOT NULL DEFAULT '/shop?filter=discount',
  bg_color TEXT NOT NULL DEFAULT '#174C3C',
  text_color TEXT NOT NULL DEFAULT '#F6F3EC',
  accent_color TEXT NOT NULL DEFAULT '#C7A66A',
  countdown_target TEXT,
  starts_at TEXT,
  ends_at TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'men',
  description_en TEXT NOT NULL DEFAULT '',
  description_bn TEXT NOT NULL DEFAULT '',
  media_key TEXT NOT NULL DEFAULT 'hero_editorial',
  match_categories_json TEXT NOT NULL DEFAULT '[]',
  sort_order INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS phone_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT NOT NULL,
  otp_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT NOT NULL,
  verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('earned_order', 'redeemed_order', 'voucher_converted', 'admin_grant', 'adjustment')),
  amount_bdt INTEGER NOT NULL,
  reference_id TEXT,
  notes TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gift_vouchers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  amount_bdt INTEGER NOT NULL,
  min_order_bdt INTEGER NOT NULL DEFAULT 0,
  issued_to_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  redeemed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  redeemed_order_number TEXT,
  status TEXT NOT NULL CHECK (status IN ('active', 'redeemed', 'expired', 'revoked')) DEFAULT 'active',
  expires_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sms_campaigns (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  audience_filter TEXT NOT NULL,
  message TEXT NOT NULL,
  total_recipients INTEGER NOT NULL DEFAULT 0,
  dispatched_count INTEGER NOT NULL DEFAULT 0,
  queued_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  gateway_status TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS agent_learnings (
  id TEXT PRIMARY KEY,
  agent_id TEXT NOT NULL,
  topic TEXT NOT NULL,
  observation TEXT NOT NULL,
  proactive_suggestion TEXT NOT NULL,
  source_event TEXT NOT NULL DEFAULT 'interaction',
  confidence REAL NOT NULL DEFAULT 0.85,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leadership_profiles (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  designation TEXT NOT NULL,
  direct_phone TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL,
  email TEXT NOT NULL,
  website_url TEXT NOT NULL,
  office_address TEXT NOT NULL,
  bio_en TEXT NOT NULL DEFAULT '',
  bio_bn TEXT NOT NULL DEFAULT '',
  photo_data_url TEXT,
  social_links_json TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS lisa_settings (
  id TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 1,
  display_name TEXT NOT NULL DEFAULT 'LIZA (LISA AI)',
  personality TEXT NOT NULL,
  languages_json TEXT NOT NULL DEFAULT '["bn","en","bilingual"]',
  sales_instructions TEXT NOT NULL,
  business_hours TEXT NOT NULL,
  escalation_rules TEXT NOT NULL,
  knowledge_sources_json TEXT NOT NULL DEFAULT '{"products":true,"bundles":true,"policies":true,"faqs":true,"companyLeadership":true}',
  abandoned_cart_recovery_enabled INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inquiries (
  id TEXT PRIMARY KEY,
  inquiry_type TEXT NOT NULL CHECK (inquiry_type IN ('customer', 'business', 'lisa_escalation', 'abandoned_cart', 'whatsapp')) DEFAULT 'customer',
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  company_name TEXT,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  source_channel TEXT NOT NULL DEFAULT 'website',
  related_product_id TEXT,
  cart_snapshot_json TEXT,
  status TEXT NOT NULL CHECK (status IN ('open', 'in_progress', 'handover_requested', 'resolved')) DEFAULT 'open',
  assigned_to TEXT,
  admin_notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS cinematic_campaigns (
  id TEXT PRIMARY KEY,
  title_en TEXT NOT NULL,
  title_bn TEXT NOT NULL,
  subtitle_en TEXT NOT NULL DEFAULT '',
  subtitle_bn TEXT NOT NULL DEFAULT '',
  eyebrow_en TEXT NOT NULL DEFAULT 'CAMPAIGN FILM',
  eyebrow_bn TEXT NOT NULL DEFAULT 'ক্যাম্পেইন ফিল্ম',
  desktop_video_url TEXT,
  mobile_video_url TEXT,
  desktop_poster_url TEXT NOT NULL DEFAULT 'media:cinematic_hero_desktop',
  mobile_poster_url TEXT NOT NULL DEFAULT 'media:cinematic_hero_mobile',
  thumbnail_url TEXT,
  cta_primary_label_en TEXT NOT NULL DEFAULT 'Explore Collection',
  cta_primary_label_bn TEXT NOT NULL DEFAULT 'কালেকশন দেখুন',
  cta_primary_url TEXT NOT NULL DEFAULT '/shop',
  cta_secondary_label_en TEXT NOT NULL DEFAULT 'Discover Our Story',
  cta_secondary_label_bn TEXT NOT NULL DEFAULT 'আমাদের গল্প জানুন',
  cta_secondary_url TEXT NOT NULL DEFAULT '#brand-story',
  cta_liza_label_en TEXT NOT NULL DEFAULT 'Ask LIZA',
  cta_liza_label_bn TEXT NOT NULL DEFAULT 'LIZA-কে জিজ্ঞাসা করুন',
  linked_target_type TEXT NOT NULL CHECK (linked_target_type IN ('all', 'collection', 'category', 'product')) DEFAULT 'all',
  linked_target_slug TEXT,
  starts_at TEXT,
  ends_at TEXT,
  sort_order INTEGER NOT NULL DEFAULT 1,
  enabled INTEGER NOT NULL DEFAULT 1,
  impressions_count INTEGER NOT NULL DEFAULT 0,
  clicks_count INTEGER NOT NULL DEFAULT 0,
  conversions_count INTEGER NOT NULL DEFAULT 0,
  attributed_revenue_bdt INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS membership_tiers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_bn TEXT NOT NULL,
  rank_order INTEGER NOT NULL,
  discount_pct REAL NOT NULL DEFAULT 0,
  benefits_json TEXT NOT NULL DEFAULT '[]',
  eligibility_rule_type TEXT NOT NULL CHECK (eligibility_rule_type IN ('default_on_register', 'manual_only', 'min_spend_bdt')) DEFAULT 'manual_only',
  min_lifetime_spend_bdt INTEGER NOT NULL DEFAULT 0,
  upgrade_mode TEXT NOT NULL CHECK (upgrade_mode IN ('manual_only', 'configured_threshold')) DEFAULT 'manual_only',
  validity_days INTEGER,
  physical_card_eligible INTEGER NOT NULL DEFAULT 0,
  card_bg_hex TEXT NOT NULL DEFAULT '#0B1422',
  card_accent_hex TEXT NOT NULL DEFAULT '#D8C29A',
  card_secondary_hex TEXT NOT NULL DEFAULT '#172A43',
  active INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS memberships (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL UNIQUE,
  tier_id TEXT NOT NULL REFERENCES membership_tiers(id),
  display_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'suspended', 'revoked', 'expired')) DEFAULT 'active',
  verification_token TEXT NOT NULL UNIQUE,
  token_version INTEGER NOT NULL DEFAULT 1,
  lifetime_spend_bdt INTEGER NOT NULL DEFAULT 0,
  member_since TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  revocation_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS membership_verification_logs (
  id TEXT PRIMARY KEY,
  membership_id TEXT REFERENCES memberships(id) ON DELETE SET NULL,
  member_id TEXT,
  token_prefix TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('verified', 'invalid', 'revoked', 'suspended', 'expired')),
  verifier_ip TEXT,
  verifier_agent TEXT,
  verified_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS physical_cards (
  id TEXT PRIMARY KEY,
  membership_id TEXT NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
  card_material TEXT NOT NULL CHECK (card_material IN ('pvc', 'metal', 'nfc_smart')) DEFAULT 'nfc_smart',
  card_status TEXT NOT NULL CHECK (card_status IN ('requested', 'in_production', 'dispatched', 'active', 'deactivated', 'lost_replaced')) DEFAULT 'requested',
  nfc_token_hash TEXT UNIQUE,
  card_last4 TEXT NOT NULL,
  shipping_address TEXT,
  courier_tracking TEXT,
  is_future_capability_order INTEGER NOT NULL DEFAULT 1,
  activated_at TEXT,
  deactivated_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  scope TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS category_product_agents (
  id TEXT PRIMARY KEY,
  category_slug TEXT NOT NULL UNIQUE,
  category_name TEXT NOT NULL,
  match_categories_json TEXT NOT NULL DEFAULT '[]',
  agent_name TEXT NOT NULL,
  assigned_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  enabled INTEGER NOT NULL DEFAULT 1,
  automation_mode TEXT NOT NULL CHECK (automation_mode IN ('autonomous_sync', 'approval_required', 'advisory_only')) DEFAULT 'approval_required',
  auto_update_enabled INTEGER NOT NULL DEFAULT 1,
  stock_sync_enabled INTEGER NOT NULL DEFAULT 1,
  metadata_opt_enabled INTEGER NOT NULL DEFAULT 1,
  low_stock_threshold INTEGER NOT NULL DEFAULT 10,
  target_restock_qty INTEGER NOT NULL DEFAULT 30,
  max_price_delta_pct INTEGER NOT NULL DEFAULT 12,
  brand_voice_directive TEXT NOT NULL,
  last_run_at TEXT,
  last_run_status TEXT NOT NULL DEFAULT 'idle',
  last_run_summary TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS category_agent_runs (
  id TEXT PRIMARY KEY,
  agent_config_id TEXT NOT NULL REFERENCES category_product_agents(id) ON DELETE CASCADE,
  category_slug TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN ('full_cycle', 'stock_sync', 'metadata_optimization', 'automated_update')),
  mode_used TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending_approval', 'applied', 'rejected', 'advisory')),
  summary TEXT NOT NULL,
  proposed_changes_json TEXT NOT NULL,
  applied_count INTEGER NOT NULL DEFAULT 0,
  triggered_by TEXT NOT NULL,
  approved_by TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  applied_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_products_dept_cat ON products(department, category, status);
CREATE INDEX IF NOT EXISTS idx_price_history_prod ON product_price_history(product_id, recorded_at ASC);
CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comm_created ON communication_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_acct_created ON accounting_entries(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hero_order ON hero_campaigns(active, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_cat_order ON categories(active, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_user ON credit_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_gift_vouchers_code ON gift_vouchers(code);
CREATE INDEX IF NOT EXISTS idx_phone_verifications_phone ON phone_verifications(phone, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_learnings_agent ON agent_learnings(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inquiries_status_created ON inquiries(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cinematic_campaigns_order ON cinematic_campaigns(enabled, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_memberships_user ON memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_memberships_member_id ON memberships(member_id);
CREATE INDEX IF NOT EXISTS idx_memberships_token ON memberships(verification_token);
CREATE INDEX IF NOT EXISTS idx_physical_cards_mem ON physical_cards(membership_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_verify_logs_time ON membership_verification_logs(verified_at DESC);
CREATE INDEX IF NOT EXISTS idx_category_agents_slug ON category_product_agents(category_slug);
CREATE INDEX IF NOT EXISTS idx_category_agent_runs_slug ON category_agent_runs(category_slug, created_at DESC);

CREATE TABLE IF NOT EXISTS pipeline_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  source TEXT NOT NULL,
  target TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  response_json TEXT,
  latency_ms INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pipeline_events_created ON pipeline_events(created_at DESC);
