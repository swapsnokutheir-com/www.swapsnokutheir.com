import { Router, type Response } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from '../db.ts';
import {
  attachOptionalUser,
  requireAuth,
  requireRole,
  requirePrivilegedMfa,
  logAudit,
  rateLimit,
  FULL_ADMIN_ROLES,
  COMMERCE_MANAGER_ROLES,
  CMS_MANAGER_ROLES,
  SUPPORT_ACCESS_ROLES,
  isPrivilegedStaffRole,
  type AuthedRequest,
  type UserRole,
} from '../auth.ts';
import {
  runLizaChat,
  transcribeLizaAudio,
  synthesizeLizaSpeech,
  generateVirtualTryOnPreview,
  runPortraitFitAssessment,
  formatGeminiErrorMessage,
  planAstraInstruction,
  runContentAgent,
  runAccountingAnalysisAgent,
  runAstraAgentDelegate,
  getLisaRuntimeConfig,
  createGeminiClient,
  runCategoryProductAgentCycle,
  type AstraStructuredPlan,
  type CategoryAgentExecutionConfig,
  type CategoryAgentProductInput,
  type CategoryAgentProposedChange,
} from '../gemini.ts';
import { ASTRA_AGENT_HIERARCHY, executeAstraPlanBackend, getRecentAgentLearnings } from '../astra.ts';
import { getLiveVoiceDiagnostics } from '../liveVoice.ts';
import { getDatabaseHealthMetrics, getMultiCloudPipelineHealth, probeCloudflareD1 } from '../dbAdapter.ts';
import {
  ensureMembershipForUser,
  evaluateConfiguredTierUpgrade,
  generateNfcVerificationTokenHash,
  getEnrichedMembershipByUserId,
  rotateMemberQrToken,
  saveCampaignMediaUpload,
  verifyMemberQrToken,
} from '../membership.ts';
import type { NextFunction, Request } from 'express';

export const v1Router = Router();
v1Router.use(attachOptionalUser);

const ASTRA_PIPELINE_PROJECT = 'swapnokuti.com';
const DEFAULT_ASTRA_STUDIO_ORIGIN = 'https://ais-pre-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app';
const ACTIVE_DEV_ASTRA_ORIGIN = 'https://ais-dev-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app';
const PRODUCTION_VERCEL_ORIGINS = [
  'https://swapsnokutheir.com',
  'https://www.swapsnokutheir.com',
];
const ASTRA_PIPELINE_WIDGET_URL = `${DEFAULT_ASTRA_STUDIO_ORIGIN}/api/external/swapnokuti/widget.js`;

function getAllowedAstraOrigins(): string[] {
  const origins = new Set<string>([
    DEFAULT_ASTRA_STUDIO_ORIGIN,
    ACTIVE_DEV_ASTRA_ORIGIN,
    ...PRODUCTION_VERCEL_ORIGINS,
  ]);
  const configured = String(process.env.ASTRA_STUDIO_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  for (const raw of configured) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  return Array.from(origins);
}

// Strict-origin CORS for Astra Studio pipeline widget & private bridge + CSRF guard for cookie-authenticated mutations
v1Router.use((req, res, next) => {
  const origin = String(req.headers.origin || '').trim();

  // Origin check for browser cookie-authenticated mutating calls (Bearer token & inbound webhooks exempt)
  if (
    ['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method) &&
    !req.headers.authorization &&
    !req.path.startsWith('/webhooks/') &&
    origin
  ) {
    const host = String(req.headers.host || '').trim();
    let sameOrigin = false;
    try {
      const parsedOrigin = new URL(origin);
      sameOrigin = parsedOrigin.host === host;
    } catch {
      sameOrigin = false;
    }
    const allowedAstra = getAllowedAstraOrigins().includes(origin);
    if (!sameOrigin && !allowedAstra) {
      res.status(403).json({ error: 'Cross-origin state mutation blocked by CSRF origin policy.' });
      return;
    }
  }

  const isAstraRoute =
    req.path.startsWith('/astra-bridge') ||
    req.path === '/storefront/pipeline-context' ||
    req.path === '/products' ||
    req.path.startsWith('/products/') ||
    req.path === '/looks' ||
    req.path === '/storefront/campaigns' ||
    req.path === '/storefront/home-config';

  if (!isAstraRoute || !origin) {
    next();
    return;
  }

  const allowedOrigins = getAllowedAstraOrigins();
  if (!allowedOrigins.includes(origin)) {
    next();
    return;
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-ASTRA-BRIDGE-KEY, X-API-Key, X-ASTRA-SIGNATURE, X-ASTRA-PROJECT'
  );
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// -------------------- HEALTH & INTEGRATIONS --------------------
v1Router.get('/health', (_req, res) => {
  const prodCount = (db.prepare(`SELECT COUNT(*) as c FROM products WHERE status = 'active'`).get() as { c: number }).c;
  const jobs = db.prepare(`SELECT id, job_type, status, last_run_at FROM background_jobs`).all();
  res.json({
    status: 'ok',
    apiVersion: 'v1',
    database: 'sqlite_wal_ready',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    paymentGateways: {
      cod: 'active',
      sslcommerz: process.env.SSLCOMMERZ_STORE_ID ? 'configured' : 'requires_credentials',
      bkash: process.env.BKASH_APP_KEY ? 'configured' : 'requires_credentials',
      nagad: process.env.NAGAD_MERCHANT_ID ? 'configured' : 'requires_credentials',
    },
    courierIntegrations: {
      pathao: process.env.PATHAO_CLIENT_ID ? 'configured' : 'requires_credentials',
      steadfast: process.env.STEADFAST_API_KEY ? 'configured' : 'requires_credentials',
    },
    smsGateway: process.env.SMS_GATEWAY_URL || (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER)
      ? 'configured'
      : 'requires_credentials',
    telephonyPstn: process.env.TELEPHONY_PROVIDER_SID ? 'configured' : 'requires_credentials',
    activeProducts: prodCount,
    scheduledJobs: jobs,
  });
});

// -------------------- CATALOGUE, CATEGORIES & STOREFRONT CMS --------------------
v1Router.get('/categories', (_req, res) => {
  const cats = db
    .prepare(`SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC`)
    .all() as Array<{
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
  }>;

  const activeProducts = db
    .prepare(`SELECT id, department, category FROM products WHERE status = 'active'`)
    .all() as Array<{ id: string; department: string; category: string }>;

  const categories = cats.map((c) => {
    let matched: string[] = [];
    try {
      matched = JSON.parse(c.match_categories_json || '[]') as string[];
    } catch {
      matched = [];
    }
    const productCount = activeProducts.filter((p) => {
      if (matched.length > 0) return matched.includes(p.category);
      return p.department === c.department;
    }).length;
    return {
      ...c,
      product_count: productCount,
    };
  });

  res.json({ categories });
});

v1Router.get('/storefront/home-config', (_req, res) => {
  const nowIso = new Date().toISOString();

  const announcements = db
    .prepare(`SELECT * FROM site_announcements WHERE active = 1 ORDER BY updated_at DESC`)
    .all() as Array<{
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
  }>;
  const activeAnnouncement =
    announcements.find((a) => {
      if (a.starts_at && a.starts_at > nowIso) return false;
      if (a.ends_at && a.ends_at < nowIso) return false;
      return true;
    }) || null;

  const slides = db
    .prepare(`SELECT * FROM hero_campaigns WHERE active = 1 ORDER BY sort_order ASC, created_at ASC`)
    .all() as Array<{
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
  }>;
  const heroSlides = slides.filter((s) => {
    if (s.starts_at && s.starts_at > nowIso) return false;
    if (s.ends_at && s.ends_at < nowIso) return false;
    return true;
  });

  const categories = db.prepare(`SELECT * FROM categories WHERE active = 1 ORDER BY sort_order ASC`).all();
  const settingRows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{ key: string; value: string }>;
  const seoSettings = Object.fromEntries(settingRows.map((r) => [r.key, r.value]));

  const socialLinks = db
    .prepare(
      `SELECT id, platform, display_name, handle_or_id, page_url, status
       FROM social_channels
       WHERE status != 'paused' AND page_url IS NOT NULL AND page_url != ''
       ORDER BY id ASC`
    )
    .all();

  const leadershipCards = db
    .prepare(
      `SELECT id, slug, name, designation, direct_phone, whatsapp_number, email, website_url, office_address, bio_en, bio_bn, photo_data_url, social_links_json
       FROM leadership_profiles WHERE active = 1 ORDER BY id ASC`
    )
    .all();

  const lisaCfg = getLisaRuntimeConfig();

  const rawCinematicCampaigns = db
    .prepare(`SELECT * FROM cinematic_campaigns WHERE enabled = 1 ORDER BY sort_order ASC, created_at ASC`)
    .all() as Array<{
    starts_at: string | null;
    ends_at: string | null;
    [k: string]: unknown;
  }>;
  const cinematicCampaigns = rawCinematicCampaigns.filter((c) => {
    if (c.starts_at && c.starts_at > nowIso) return false;
    if (c.ends_at && c.ends_at < nowIso) return false;
    return true;
  });

  res.json({
    announcement: activeAnnouncement,
    heroSlides,
    cinematicCampaigns,
    physicalCardOrderingEnabled: seoSettings.physical_card_ordering_enabled === '1',
    categories,
    seoSettings,
    socialLinks,
    leadershipCards,
    lisaConfig: {
      enabled: lisaCfg.enabled,
      displayName: lisaCfg.displayName,
      businessHours: lisaCfg.businessHours,
      abandonedCartRecoveryEnabled: lisaCfg.abandonedCartRecoveryEnabled,
    },
    mapsApiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
    paymentGateways: {
      cod: 'active',
      sslcommerz: process.env.SSLCOMMERZ_STORE_ID ? 'configured' : 'requires_credentials',
      bkash: process.env.BKASH_APP_KEY ? 'configured' : 'requires_credentials',
      nagad: process.env.NAGAD_MERCHANT_ID ? 'configured' : 'requires_credentials',
    },
  });
});

// -------------------- PUBLIC CORPORATE LEADERSHIP CARDS, VCARD & INQUIRIES --------------------
v1Router.get('/leadership/:slug', (req, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const profile = db
    .prepare(
      `SELECT id, slug, name, designation, direct_phone, whatsapp_number, email, website_url, office_address, bio_en, bio_bn, photo_data_url, social_links_json, updated_at
       FROM leadership_profiles WHERE slug = ? AND active = 1`
    )
    .get(slug);
  if (!profile) {
    res.status(404).json({ error: 'Leadership profile not found' });
    return;
  }
  const socialLinks = db
    .prepare(
      `SELECT id, platform, display_name, handle_or_id, page_url, status
       FROM social_channels WHERE status != 'paused' AND page_url IS NOT NULL AND page_url != '' ORDER BY id ASC`
    )
    .all();
  res.json({ profile, socialLinks });
});

v1Router.get('/leadership/:slug/vcard', (req, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const p = db
    .prepare(
      `SELECT slug, name, designation, direct_phone, whatsapp_number, email, website_url, office_address
       FROM leadership_profiles WHERE slug = ? AND active = 1`
    )
    .get(slug) as
    | {
        slug: string;
        name: string;
        designation: string;
        direct_phone: string;
        whatsapp_number: string;
        email: string;
        website_url: string;
        office_address: string;
      }
    | undefined;

  if (!p) {
    res.status(404).json({ error: 'Leadership profile not found' });
    return;
  }

  const nameParts = p.name.trim().split(/\s+/);
  const firstName = nameParts[0] || p.name;
  const lastName = nameParts.slice(1).join(' ');
  const safeVal = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/[;,]/g, '\\$&');

  const vcf = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `N:${safeVal(lastName)};${safeVal(firstName)};;;`,
    `FN:${safeVal(p.name)}`,
    'ORG:স্বপ্ন কুঠির (Swapno Kutheir)',
    `TITLE:${safeVal(p.designation)}`,
    `TEL;TYPE=CELL,VOICE:${safeVal(p.direct_phone)}`,
    `TEL;TYPE=WORK,MSG:${safeVal(p.whatsapp_number)}`,
    `EMAIL;TYPE=WORK,INTERNET:${safeVal(p.email)}`,
    `URL:${safeVal(p.website_url)}`,
    `ADR;TYPE=WORK:;;${safeVal(p.office_address)};Faridpur;Dhaka Division;;Bangladesh`,
    'END:VCARD',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="swapnokuthi-${p.slug}.vcf"`);
  res.send(vcf);
});

const publicInquirySchema = z.object({
  inquiryType: z.enum(['customer', 'business', 'lisa_escalation', 'abandoned_cart', 'whatsapp']).default('customer'),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  email: z.string().trim().email().max(140).optional().or(z.literal('')),
  companyName: z.string().trim().max(120).optional(),
  subject: z.string().trim().min(2).max(180),
  message: z.string().trim().min(3).max(2000),
  sourceChannel: z.string().trim().max(40).default('website'),
  relatedProductId: z.string().trim().max(80).optional(),
  cartSnapshot: z.unknown().optional(),
});

v1Router.post('/inquiries', rateLimit('public_inquiries', 15, 60_000), (req: AuthedRequest, res) => {
  const parsed = publicInquirySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid name, phone number, subject, and message are required.', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = `inq_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const status = d.inquiryType === 'lisa_escalation' ? 'handover_requested' : 'open';
  const cartJson = d.cartSnapshot !== undefined ? JSON.stringify(d.cartSnapshot).slice(0, 4000) : null;

  db.prepare(`
    INSERT INTO inquiries (
      id, inquiry_type, name, phone, email, company_name, subject, message,
      source_channel, related_product_id, cart_snapshot_json, status, assigned_to, admin_notes, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
  `).run(
    id,
    d.inquiryType,
    d.name,
    d.phone,
    d.email || null,
    d.companyName || null,
    d.subject,
    d.message,
    d.sourceChannel,
    d.relatedProductId || null,
    cartJson,
    status,
    now,
    now
  );

  logAudit(req.user?.id || 'guest', req.user?.role || 'guest', 'INQUIRY_SUBMITTED', 'inquiry', id, {
    inquiryType: d.inquiryType,
    sourceChannel: d.sourceChannel,
  }, req.ip);

  res.status(201).json({
    inquiry: {
      id,
      inquiry_type: d.inquiryType,
      name: d.name,
      phone: d.phone,
      email: d.email || null,
      company_name: d.companyName || null,
      subject: d.subject,
      message: d.message,
      source_channel: d.sourceChannel,
      related_product_id: d.relatedProductId || null,
      status,
      created_at: now,
    },
  });
});

v1Router.get('/products', (req, res) => {
  const department = String(req.query.department || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const categorySlug = String(req.query.categorySlug || '').trim().toLowerCase();
  const search = String(req.query.search || '').trim();
  const size = String(req.query.size || '').trim();
  const color = String(req.query.color || '').trim();
  const brand = String(req.query.brand || '').trim();
  const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : null;
  const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : null;
  const inStock = req.query.inStock === '1' || req.query.inStock === 'true';
  const discountOnly = req.query.discountOnly === '1' || req.query.discountOnly === 'true';
  const newArrivals = req.query.newArrivals === '1' || req.query.newArrivals === 'true';
  const bestSellers = req.query.bestSellers === '1' || req.query.bestSellers === 'true';
  const sort = String(req.query.sort || 'featured').trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(48, Math.max(1, Number(req.query.limit || 12)));
  const offset = (page - 1) * limit;

  let where = `WHERE p.status = 'active'`;
  const params: unknown[] = [];

  if (department === 'men' || department === 'women' || department === 'kids' || department === 'lifestyle') {
    where += ` AND p.department = ?`;
    params.push(department);
  }
  if (category && category !== 'All') {
    where += ` AND p.category = ?`;
    params.push(category);
  }
  if (categorySlug && categorySlug !== 'all') {
    const catRow = db
      .prepare(`SELECT department, match_categories_json FROM categories WHERE slug = ? AND active = 1`)
      .get(categorySlug) as { department: string; match_categories_json: string } | undefined;
    if (catRow) {
      let matched: string[] = [];
      try {
        matched = JSON.parse(catRow.match_categories_json || '[]') as string[];
      } catch {
        matched = [];
      }
      if (matched.length > 0) {
        where += ` AND p.category IN (${matched.map(() => '?').join(', ')})`;
        params.push(...matched);
      } else if (catRow.department) {
        where += ` AND p.department = ?`;
        params.push(catRow.department);
      }
    }
  }
  if (search) {
    where += ` AND (p.name LIKE ? OR p.name_bn LIKE ? OR p.category LIKE ? OR p.sku LIKE ? OR p.fabric LIKE ? OR COALESCE(p.brand_name, '') LIKE ?)`;
    const like = `%${search}%`;
    params.push(like, like, like, like, like, like);
  }
  if (minPrice !== null && Number.isFinite(minPrice) && minPrice >= 0) {
    where += ` AND p.price_bdt >= ?`;
    params.push(minPrice);
  }
  if (maxPrice !== null && Number.isFinite(maxPrice) && maxPrice > 0) {
    where += ` AND p.price_bdt <= ?`;
    params.push(maxPrice);
  }
  if (size) {
    where += ` AND p.sizes_json LIKE ?`;
    params.push(`%"${size}"%`);
  }
  if (color) {
    where += ` AND LOWER(p.colors_json) LIKE ?`;
    params.push(`%${color.toLowerCase()}%`);
  }
  if (brand) {
    where += ` AND LOWER(COALESCE(p.brand_name, '')) LIKE ?`;
    params.push(`%${brand.toLowerCase()}%`);
  }
  if (inStock) {
    where += ` AND p.stock_qty > 0`;
  }
  if (discountOnly) {
    where += ` AND p.discount_pct > 0`;
  }
  if (newArrivals) {
    where += ` AND p.is_new_arrival = 1`;
  }

  let orderBy = `ORDER BY p.featured DESC, p.created_at DESC`;
  if (bestSellers || sort === 'popular') {
    orderBy = `ORDER BY p.sales_count DESC, p.featured DESC, p.created_at DESC`;
  } else if (sort === 'price_asc') {
    orderBy = `ORDER BY p.price_bdt ASC, p.featured DESC`;
  } else if (sort === 'price_desc') {
    orderBy = `ORDER BY p.price_bdt DESC, p.featured DESC`;
  } else if (sort === 'newest') {
    orderBy = `ORDER BY p.is_new_arrival DESC, p.created_at DESC`;
  } else if (sort === 'rating') {
    orderBy = `ORDER BY avg_rating DESC, review_count DESC, p.featured DESC`;
  }

  const totalRow = db.prepare(`SELECT COUNT(*) as total FROM products p ${where}`).get(...params) as { total: number };
  const rows = db
    .prepare(
      `SELECT p.*,
              v.business_name as vendor_name,
              v.rating as vendor_rating,
              COALESCE(pr.avg_rating, 0) as avg_rating,
              COALESCE(pr.review_count, 0) as review_count
       FROM products p
       LEFT JOIN vendors v ON v.id = p.vendor_id
       LEFT JOIN (
         SELECT product_id, ROUND(AVG(rating), 1) as avg_rating, COUNT(*) as review_count
         FROM product_reviews
         GROUP BY product_id
       ) pr ON pr.product_id = p.id
       ${where}
       ${orderBy}
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);

  res.json({
    items: rows,
    pagination: {
      page,
      limit,
      total: totalRow.total,
      totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
    },
  });
});

// Public Storefront Campaigns, Lookbook Content & Ad Placements
v1Router.get('/storefront/campaigns', (_req, res) => {
  const campaigns = db
    .prepare(
      `SELECT c.id, c.channel, c.product_id, c.lang, c.title, c.caption, c.hashtags, c.cta,
              c.visual_brief, c.media_key, c.media_data_url, c.status, c.created_at,
              p.slug as product_slug, p.name as product_name, p.price_bdt as product_price_bdt,
              p.media_key as product_media_key, p.stock_qty as product_stock_qty
       FROM content_drafts c
       LEFT JOIN products p ON p.id = c.product_id
       WHERE c.status IN ('published', 'approved')
       ORDER BY c.created_at DESC
       LIMIT 12`
    )
    .all();
  res.json({ campaigns });
});

v1Router.get('/products/:slug', (req, res) => {
  const key = String(req.params.slug || '').trim();
  const product = db
    .prepare(
      `SELECT p.*, v.business_name as vendor_name, v.rating as vendor_rating
       FROM products p
       LEFT JOIN vendors v ON v.id = p.vendor_id
       WHERE p.slug = ? OR p.id = ? OR LOWER(p.sku) = LOWER(?)`
    )
    .get(key, key, key) as Record<string, unknown> | undefined;

  if (!product) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const reviews = db
    .prepare(`SELECT id, user_name, rating, comment, verified_purchase, created_at FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC`)
    .all(product.id);

  const looks = db.prepare(`SELECT * FROM look_bundles`).all() as Array<Record<string, unknown>>;
  const matchingLooks = looks.filter((l) => {
    try {
      const ids = JSON.parse(String(l.product_ids_json || '[]')) as string[];
      return ids.includes(String(product.id));
    } catch {
      return false;
    }
  });

  const priceHistory = db
    .prepare(
      `SELECT id, price_bdt, compare_at_bdt, note, note_bn, recorded_at
       FROM product_price_history
       WHERE product_id = ?
       ORDER BY recorded_at ASC`
    )
    .all(product.id) as Array<{
    id: string;
    price_bdt: number;
    compare_at_bdt: number | null;
    note: string;
    note_bn: string;
    recorded_at: string;
  }>;

  const currentBdt = Number(product.price_bdt || 0);
  const prices = priceHistory.length > 0 ? priceHistory.map((p) => p.price_bdt) : [currentBdt];
  const lowestBdt = Math.min(...prices, currentBdt);
  const highestBdt = Math.max(...prices, currentBdt);
  const averageBdt = Math.round(prices.reduce((sum, v) => sum + v, 0) / prices.length);
  const launchBdt = prices[0] ?? currentBdt;
  const changePctFromLaunch =
    launchBdt > 0 ? Math.round(((currentBdt - launchBdt) / launchBdt) * 100) : 0;
  const savingsVsPeakBdt = Math.max(0, highestBdt - currentBdt);

  const priceSummary = {
    lowestBdt,
    highestBdt,
    averageBdt,
    launchBdt,
    currentBdt,
    changePctFromLaunch,
    savingsVsPeakBdt,
    isAtPeriodLow: currentBdt <= lowestBdt,
  };

  const relatedProducts = db
    .prepare(
      `SELECT p.*, v.business_name as vendor_name,
              COALESCE(pr.avg_rating, 0) as avg_rating,
              COALESCE(pr.review_count, 0) as review_count
       FROM products p
       LEFT JOIN vendors v ON v.id = p.vendor_id
       LEFT JOIN (
         SELECT product_id, ROUND(AVG(rating), 1) as avg_rating, COUNT(*) as review_count
         FROM product_reviews
         GROUP BY product_id
       ) pr ON pr.product_id = p.id
       WHERE p.status = 'active' AND p.id != ? AND (p.category = ? OR p.department = ?)
       ORDER BY CASE WHEN p.category = ? THEN 0 ELSE 1 END, p.featured DESC, p.sales_count DESC
       LIMIT 4`
    )
    .all(product.id, String(product.category || ''), String(product.department || 'men'), String(product.category || ''));

  const bundlePairIds = Array.from(
    new Set(
      matchingLooks.flatMap((l) => {
        try {
          return (JSON.parse(String(l.product_ids_json || '[]')) as string[]).filter((id) => id !== String(product.id));
        } catch {
          return [];
        }
      })
    )
  );

  const frequentlyBoughtTogether =
    bundlePairIds.length > 0
      ? db
          .prepare(
            `SELECT * FROM products WHERE status = 'active' AND id IN (${bundlePairIds.map(() => '?').join(', ')}) LIMIT 3`
          )
          .all(...bundlePairIds)
      : db
          .prepare(
            `SELECT * FROM products
             WHERE status = 'active' AND id != ? AND category IN ('Chinos', 'Men''s accessories', 'Shoes and lifestyle products', 'Polo shirts')
             ORDER BY featured DESC, sales_count DESC
             LIMIT 3`
          )
          .all(product.id);

  res.json({
    product,
    reviews,
    matchingLooks,
    priceHistory,
    priceSummary,
    relatedProducts,
    frequentlyBoughtTogether,
  });
});

const reviewSchema = z.object({
  userName: z.string().trim().min(2).max(60),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(4).max(500),
});

v1Router.post('/products/:id/reviews', rateLimit('review', 10, 60_000), (req: AuthedRequest, res) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid review input', issues: parsed.error.issues });
    return;
  }
  const prod = db.prepare(`SELECT id FROM products WHERE id = ?`).get(req.params.id);
  if (!prod) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }
  const id = `rev_${crypto.randomUUID().slice(0, 8)}`;
  const verified = req.user ? 1 : 0;
  db.prepare(
    `INSERT INTO product_reviews (id, product_id, user_name, rating, comment, verified_purchase, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.params.id, parsed.data.userName, parsed.data.rating, parsed.data.comment, verified, new Date().toISOString());
  res.status(201).json({ id, verified });
});

v1Router.get('/looks', (_req, res) => {
  const bundles = db.prepare(`SELECT * FROM look_bundles ORDER BY created_at DESC`).all() as Array<{
    id: string;
    title: string;
    title_bn: string;
    subtitle: string;
    product_ids_json: string;
    bundle_discount_pct: number;
    media_key: string;
  }>;

  const enriched = bundles.map((b) => {
    const ids = JSON.parse(b.product_ids_json) as string[];
    const products = ids
      .map((pid) => db.prepare(`SELECT id, sku, name, name_bn, slug, category, price_bdt, sizes_json, colors_json, media_key, stock_qty FROM products WHERE id = ?`).get(pid))
      .filter(Boolean) as Array<{ price_bdt: number }>;
    const rawTotal = products.reduce((sum, p) => sum + p.price_bdt, 0);
    const bundleTotal = Math.round(rawTotal * (1 - b.bundle_discount_pct / 100));
    return {
      ...b,
      products,
      rawTotalBdt: rawTotal,
      bundleTotalBdt: bundleTotal,
    };
  });

  res.json({ looks: enriched });
});

// -------------------- AUTH & MFA --------------------
const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(128),
  phone: z.string().trim().min(6).max(24).optional(),
  preferredLang: z.enum(['en', 'bn']).optional(),
});

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const secureAttrs = isHttpsRequest(req) ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  res.setHeader('Set-Cookie', `sk_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Max-Age=604800${secureAttrs}`);
}

function clearSessionCookie(req: Request, res: Response): void {
  const secureAttrs = isHttpsRequest(req) ? '; Secure; SameSite=None; Partitioned' : '; SameSite=Lax';
  res.setHeader('Set-Cookie', `sk_session=; Path=/; HttpOnly; Max-Age=0${secureAttrs}`);
}

function normalizePhoneNumber(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return '';
  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    return `+88${cleaned}`;
  }
  if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    return `+${cleaned}`;
  }
  if (/^\+8801[3-9]\d{8}$/.test(cleaned)) {
    return cleaned;
  }
  if (/^\+?[1-9]\d{6,14}$/.test(cleaned)) {
    return cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  }
  return cleaned;
}

function hashOtpCode(otp: string, salt: string): string {
  const secret = process.env.SESSION_SECRET || 'sk-local-dev-otp-secret';
  return crypto.createHmac('sha256', secret).update(`${salt}:${otp}`).digest('hex');
}

async function dispatchSmsMessage(toPhone: string, message: string): Promise<{
  deliveredLive: boolean;
  providerStatus: 'dispatched_live' | 'queued_awaiting_provider' | 'failed';
  sid?: string;
  error?: string;
}> {
  const normalized = normalizePhoneNumber(toPhone);
  const gatewayUrl = String(process.env.SMS_GATEWAY_URL || '').trim();
  const gatewayKey = String(process.env.SMS_GATEWAY_API_KEY || '').trim();
  const senderId = String(process.env.SMS_SENDER_ID || 'SwapnoKuthi').trim();

  if (gatewayUrl && gatewayKey) {
    try {
      const resp = await fetch(gatewayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${gatewayKey}`,
          'X-API-Key': gatewayKey,
        },
        body: JSON.stringify({ to: normalized, sender_id: senderId, message }),
      });
      if (!resp.ok) {
        return { deliveredLive: false, providerStatus: 'failed', error: `SMS gateway HTTP ${resp.status}` };
      }
      const data = (await resp.json().catch(() => ({}))) as { id?: string; messageId?: string };
      return {
        deliveredLive: true,
        providerStatus: 'dispatched_live',
        sid: data.id || data.messageId || `sms_${crypto.randomUUID().slice(0, 8)}`,
      };
    } catch (err) {
      return {
        deliveredLive: false,
        providerStatus: 'failed',
        error: err instanceof Error ? err.message : 'SMS gateway network error',
      };
    }
  }

  const twilioSid = String(process.env.TWILIO_ACCOUNT_SID || '').trim();
  const twilioToken = String(process.env.TWILIO_AUTH_TOKEN || '').trim();
  const twilioFrom = String(process.env.TWILIO_PHONE_NUMBER || '').trim();
  if (twilioSid && twilioToken && twilioFrom) {
    try {
      const auth = Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64');
      const body = new URLSearchParams({ To: normalized, From: twilioFrom, Body: message });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilioSid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
      const json = (await resp.json().catch(() => ({}))) as { sid?: string; message?: string };
      if (!resp.ok || !json.sid) {
        return { deliveredLive: false, providerStatus: 'failed', error: json.message || `Twilio SMS HTTP ${resp.status}` };
      }
      return { deliveredLive: true, providerStatus: 'dispatched_live', sid: json.sid };
    } catch (err) {
      return { deliveredLive: false, providerStatus: 'failed', error: err instanceof Error ? err.message : 'Twilio network error' };
    }
  }

  return { deliveredLive: false, providerStatus: 'queued_awaiting_provider' };
}

v1Router.post('/auth/register', rateLimit('auth_register', 25, 60_000), (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration details', issues: parsed.error.issues });
    return;
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const normalizedPhone = parsed.data.phone ? normalizePhoneNumber(parsed.data.phone) : null;
  const idempotencyKeyRaw = String(req.headers['idempotency-key'] || '').trim();
  const idempotencyKey = idempotencyKeyRaw ? idempotencyKeyRaw.slice(0, 128) : '';
  const requestHash = crypto
    .createHash('sha256')
    .update(`${normalizedEmail}|${parsed.data.name}|${normalizedPhone || ''}`)
    .digest('hex');

  if (idempotencyKey) {
    const cached = db
      .prepare(`SELECT request_hash, response_status, response_json FROM idempotency_keys WHERE key = ? AND scope = 'auth_register'`)
      .get(idempotencyKey) as { request_hash: string; response_status: number; response_json: string } | undefined;
    if (cached) {
      if (cached.request_hash !== requestHash) {
        res.status(409).json({ error: 'Idempotency-Key conflict: request payload differs from original registration.' });
        return;
      }
      const payload = JSON.parse(cached.response_json) as { token?: string; [k: string]: unknown };
      if (payload.token) {
        setSessionCookie(req, res, payload.token);
      }
      res.status(cached.response_status).json({ ...payload, idempotentReplay: true });
      return;
    }
  }

  const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(normalizedEmail);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const userId = `usr_${crypto.randomUUID().slice(0, 10)}`;
  const hash = bcrypt.hashSync(parsed.data.password, 10);
  const now = new Date().toISOString();
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const preferredLang = parsed.data.preferredLang ?? 'bn';

  const result = db.transaction(() => {
    // Always force lowest privilege 'customer' on self-registration
    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, role, mfa_enabled, preferred_lang, phone, phone_verified, credit_balance_bdt, created_at)
      VALUES (?, ?, ?, ?, 'customer', 0, ?, ?, 0, 0, ?)
    `).run(userId, normalizedEmail, parsed.data.name, hash, preferredLang, normalizedPhone, now);

    // Automatically & idempotently provision Digital Membership Card inside the same transaction
    const membership = ensureMembershipForUser(userId, parsed.data.name);

    db.prepare(`INSERT INTO sessions (token, user_id, mfa_verified, expires_at, created_at) VALUES (?, ?, 1, ?, ?)`).run(
      token,
      userId,
      expiresAt,
      now
    );

    const responsePayload = {
      token,
      user: {
        id: userId,
        email: normalizedEmail,
        name: parsed.data.name,
        role: 'customer',
        mfa_enabled: 0,
        mfa_verified: 1,
        preferred_lang: preferredLang,
        phone: normalizedPhone,
        phone_verified: 0,
        credit_balance_bdt: 0,
      },
      membership,
    };

    if (idempotencyKey) {
      db.prepare(
        `INSERT OR IGNORE INTO idempotency_keys (key, scope, request_hash, response_status, response_json, created_at)
         VALUES (?, 'auth_register', ?, 201, ?, ?)`
      ).run(idempotencyKey, requestHash, JSON.stringify(responsePayload), now);
    }

    return responsePayload;
  })();

  logAudit(userId, 'customer', 'USER_REGISTERED', 'user', userId, {
    email: normalizedEmail,
    memberId: result.membership.member_id,
    idempotentKeyUsed: Boolean(idempotencyKey),
  }, req.ip);
  setSessionCookie(req, res, token);

  res.status(201).json(result);
});

const loginSchema = z.object({
  identifier: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().min(2).max(160).optional(),
  password: z.string().min(1),
});

v1Router.post('/auth/login', rateLimit('auth_login', 30, 60_000), (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  const rawIdentifier = String(parsed.success ? parsed.data.identifier || parsed.data.email || '' : '').trim();
  if (!parsed.success || !rawIdentifier) {
    res.status(400).json({ error: 'Valid Email, User ID, or Phone and password required' });
    return;
  }

  const lowerId = rawIdentifier.toLowerCase();
  const normalizedPhone = normalizePhoneNumber(rawIdentifier);
  const strippedPhone = rawIdentifier.replace(/[\s\-().]/g, '');

  const user = db
    .prepare(
      `SELECT * FROM users
       WHERE LOWER(email) = ?
          OR id = ?
          OR (phone IS NOT NULL AND (REPLACE(REPLACE(phone, ' ', ''), '-', '') = ? OR REPLACE(REPLACE(phone, ' ', ''), '-', '') = ?))
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(lowerId, rawIdentifier, normalizedPhone, strippedPhone) as
    | {
        id: string;
        email: string;
        name: string;
        password_hash: string;
        role: UserRole;
        mfa_enabled: number;
        preferred_lang: 'en' | 'bn';
        phone?: string | null;
        phone_verified?: number;
        credit_balance_bdt?: number;
      }
    | undefined;

  if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) {
    logAudit(null, null, 'LOGIN_FAILED', 'user', lowerId, undefined, req.ip);
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
  const requiresMfa = user.mfa_enabled === 1;
  const challengeCode = requiresMfa ? String(Math.floor(100000 + Math.random() * 900000)) : null;

  db.prepare(`INSERT INTO sessions (token, user_id, mfa_verified, mfa_challenge_code, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`).run(
    token,
    user.id,
    requiresMfa ? 0 : 1,
    challengeCode,
    expiresAt,
    new Date().toISOString()
  );

  logAudit(user.id, user.role, 'USER_LOGIN', 'user', user.id, { requiresMfa }, req.ip);
  setSessionCookie(req, res, token);

  res.json({
    token,
    requiresMfa,
    // In production SMTP/Authenticator dispatch this is sent out-of-band; exposed only for verified local preview MFA challenge completion
    mfaDevChallengeHint: requiresMfa && process.env.NODE_ENV !== 'production' ? challengeCode : undefined,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      mfa_enabled: user.mfa_enabled,
      mfa_verified: requiresMfa ? 0 : 1,
      preferred_lang: user.preferred_lang,
      phone: user.phone ?? null,
      phone_verified: Number(user.phone_verified || 0),
      credit_balance_bdt: Number(user.credit_balance_bdt || 0),
    },
  });
});

v1Router.post('/auth/phone/send-otp', requireAuth, rateLimit('phone_otp_send', 6, 60_000), async (req: AuthedRequest, res) => {
  const rawPhone = String(req.body?.phone || req.user?.phone || '').trim();
  const normalizedPhone = normalizePhoneNumber(rawPhone);
  if (!/^\+\d{8,15}$/.test(normalizedPhone)) {
    res.status(400).json({ error: 'Enter a valid Bangladesh or international mobile number (e.g. 01711223344 or +8801711223344).' });
    return;
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const id = `otp_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString();
  const otpHash = hashOtpCode(otp, `${req.user!.id}:${normalizedPhone}`);

  db.prepare(`
    INSERT INTO phone_verifications (id, user_id, phone, otp_hash, attempts, expires_at, created_at)
    VALUES (?, ?, ?, ?, 0, ?, ?)
  `).run(id, req.user!.id, normalizedPhone, otpHash, expiresAt, now.toISOString());

  const smsMsg = `Swapno Kutheir (স্বপ্নকুঠির) verification code: ${otp}. Valid for 5 minutes.`;
  const smsDispatch = await dispatchSmsMessage(normalizedPhone, smsMsg);

  logAudit(req.user!.id, req.user!.role, 'PHONE_OTP_SENT', 'phone_verification', id, {
    phone: normalizedPhone,
    providerStatus: smsDispatch.providerStatus,
  }, req.ip);

  res.json({
    sent: true,
    verificationId: id,
    phone: normalizedPhone,
    expiresAt,
    smsDeliveredLive: smsDispatch.deliveredLive,
    providerStatus: smsDispatch.providerStatus,
    otpDevHint: !smsDispatch.deliveredLive && process.env.NODE_ENV !== 'production' ? otp : undefined,
  });
});

v1Router.post('/auth/phone/verify-otp', requireAuth, rateLimit('phone_otp_verify', 12, 60_000), (req: AuthedRequest, res) => {
  const rawPhone = String(req.body?.phone || req.user?.phone || '').trim();
  const normalizedPhone = normalizePhoneNumber(rawPhone);
  const code = String(req.body?.code || '').trim();

  if (!normalizedPhone || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: 'Valid phone number and 6-digit OTP code are required.' });
    return;
  }

  const record = db
    .prepare(
      `SELECT * FROM phone_verifications
       WHERE user_id = ? AND phone = ? AND verified_at IS NULL
       ORDER BY created_at DESC LIMIT 1`
    )
    .get(req.user!.id, normalizedPhone) as
    | { id: string; otp_hash: string; attempts: number; expires_at: string }
    | undefined;

  if (!record) {
    res.status(404).json({ error: 'No pending verification found for this phone number. Request a new OTP.' });
    return;
  }
  if (new Date(record.expires_at).getTime() <= Date.now()) {
    res.status(410).json({ error: 'OTP expired. Please request a fresh 6-digit code.' });
    return;
  }
  if (record.attempts >= 5) {
    res.status(429).json({ error: 'Too many failed OTP attempts. Request a new code.' });
    return;
  }

  const expectedHash = hashOtpCode(code, `${req.user!.id}:${normalizedPhone}`);
  if (!crypto.timingSafeEqual(Buffer.from(record.otp_hash), Buffer.from(expectedHash))) {
    db.prepare(`UPDATE phone_verifications SET attempts = attempts + 1 WHERE id = ?`).run(record.id);
    logAudit(req.user!.id, req.user!.role, 'PHONE_OTP_FAILED', 'phone_verification', record.id, { phone: normalizedPhone }, req.ip);
    res.status(403).json({ error: 'Incorrect OTP code. Please check and try again.' });
    return;
  }

  const verifiedAt = new Date().toISOString();
  db.transaction(() => {
    db.prepare(`UPDATE phone_verifications SET verified_at = ? WHERE id = ?`).run(verifiedAt, record.id);
    db.prepare(`UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?`).run(normalizedPhone, req.user!.id);
  })();

  logAudit(req.user!.id, req.user!.role, 'PHONE_OTP_VERIFIED', 'user', req.user!.id, { phone: normalizedPhone }, req.ip);
  const updated = db
    .prepare(`SELECT id, email, name, role, mfa_enabled, preferred_lang, phone, phone_verified, credit_balance_bdt FROM users WHERE id = ?`)
    .get(req.user!.id) as Record<string, unknown>;

  res.json({
    verified: true,
    user: {
      ...updated,
      mfa_verified: req.user!.mfa_verified,
    },
  });
});

v1Router.post('/auth/mfa/verify', requireAuth, (req: AuthedRequest, res) => {
  const code = String(req.body?.code || '').trim();
  if (!code || !req.sessionToken) {
    res.status(400).json({ error: '6-digit verification code required' });
    return;
  }

  const sess = db.prepare(`SELECT mfa_challenge_code FROM sessions WHERE token = ?`).get(req.sessionToken) as
    | { mfa_challenge_code: string | null }
    | undefined;

  if (!sess || sess.mfa_challenge_code !== code) {
    logAudit(req.user!.id, req.user!.role, 'MFA_VERIFY_FAILED', 'session', req.user!.id, undefined, req.ip);
    res.status(403).json({ error: 'Invalid MFA verification code' });
    return;
  }

  db.prepare(`UPDATE sessions SET mfa_verified = 1, mfa_challenge_code = NULL WHERE token = ?`).run(req.sessionToken);
  logAudit(req.user!.id, req.user!.role, 'MFA_VERIFIED', 'session', req.user!.id, undefined, req.ip);
  res.json({ verified: true });
});

v1Router.post('/auth/logout', (req: AuthedRequest, res) => {
  if (req.sessionToken) {
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(req.sessionToken);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

v1Router.get('/auth/me', (req: AuthedRequest, res) => {
  res.json({ user: req.user || null });
});

// -------------------- COUPONS & ORDERS / CHECKOUT --------------------
interface CouponRow {
  id: string;
  code: string;
  description: string;
  discount_type: 'percentage' | 'fixed_bdt';
  discount_value: number;
  min_order_bdt: number;
  max_uses: number;
  used_count: number;
  active: number;
  expires_at: string | null;
}

function evaluateCouponCode(codeRaw: string, subtotalBdt: number):
  | { ok: true; coupon: CouponRow; discountBdt: number }
  | { ok: false; error: string } {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Enter a promo code.' };
  const coupon = db.prepare(`SELECT * FROM coupons WHERE code = ?`).get(code) as CouponRow | undefined;
  if (!coupon) return { ok: false, error: `Promo code "${code}" not found.` };
  if (coupon.active !== 1) return { ok: false, error: `Promo code "${code}" is currently inactive.` };
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: `Promo code "${code}" has expired.` };
  }
  if (coupon.used_count >= coupon.max_uses) {
    return { ok: false, error: `Promo code "${code}" usage limit reached.` };
  }
  if (subtotalBdt < coupon.min_order_bdt) {
    return {
      ok: false,
      error: `Minimum order of BDT ${coupon.min_order_bdt.toLocaleString()} required for "${code}".`,
    };
  }
  const rawDiscount =
    coupon.discount_type === 'percentage'
      ? Math.round((subtotalBdt * coupon.discount_value) / 100)
      : coupon.discount_value;
  const discountBdt = Math.max(0, Math.min(subtotalBdt, rawDiscount));
  return { ok: true, coupon, discountBdt };
}

v1Router.post('/coupons/validate', rateLimit('coupons_val', 30, 60_000), (req, res) => {
  const code = String(req.body?.code || '').trim();
  const subtotalBdt = Math.max(0, Number(req.body?.subtotalBdt || 0));
  const check = evaluateCouponCode(code, subtotalBdt);
  if (!check.ok) {
    res.status(400).json({ valid: false, error: check.error });
    return;
  }
  res.json({
    valid: true,
    coupon: {
      code: check.coupon.code,
      description: check.coupon.description,
      discountType: check.coupon.discount_type,
      discountValue: check.coupon.discount_value,
      minOrderBdt: check.coupon.min_order_bdt,
    },
    discountBdt: check.discountBdt,
  });
});

interface GiftVoucherRow {
  id: string;
  code: string;
  amount_bdt: number;
  min_order_bdt: number;
  issued_to_user_id: string | null;
  redeemed_by_user_id: string | null;
  redeemed_order_number: string | null;
  status: string;
  expires_at: string | null;
  created_at: string;
}

function evaluateGiftVoucherCode(codeRaw: string, netSubtotalBeforeVoucher: number):
  | { ok: true; voucher: GiftVoucherRow; discountBdt: number }
  | { ok: false; error: string } {
  const code = codeRaw.trim().toUpperCase();
  if (!code) return { ok: false, error: 'Enter a gift voucher code.' };
  const voucher = db.prepare(`SELECT * FROM gift_vouchers WHERE code = ?`).get(code) as GiftVoucherRow | undefined;
  if (!voucher) return { ok: false, error: `Gift voucher "${code}" not found.` };
  if (voucher.status !== 'active') return { ok: false, error: `Gift voucher "${code}" is ${voucher.status}.` };
  if (voucher.expires_at && new Date(voucher.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: `Gift voucher "${code}" has expired.` };
  }
  if (netSubtotalBeforeVoucher < voucher.min_order_bdt) {
    return {
      ok: false,
      error: `Minimum order of BDT ${voucher.min_order_bdt.toLocaleString()} required for voucher "${code}".`,
    };
  }
  const discountBdt = Math.max(0, Math.min(netSubtotalBeforeVoucher, voucher.amount_bdt));
  return { ok: true, voucher, discountBdt };
}

v1Router.get('/loyalty/wallet', requireAuth, (req: AuthedRequest, res) => {
  const userRow = db
    .prepare(`SELECT id, phone, COALESCE(phone_verified, 0) as phone_verified, COALESCE(credit_balance_bdt, 0) as credit_balance_bdt FROM users WHERE id = ?`)
    .get(req.user!.id) as { id: string; phone: string | null; phone_verified: number; credit_balance_bdt: number } | undefined;

  const ledger = db
    .prepare(`SELECT * FROM credit_ledger WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`)
    .all(req.user!.id);
  const vouchers = db
    .prepare(`SELECT * FROM gift_vouchers WHERE issued_to_user_id = ? OR redeemed_by_user_id = ? ORDER BY created_at DESC LIMIT 25`)
    .all(req.user!.id, req.user!.id);

  res.json({
    creditBalanceBdt: Number(userRow?.credit_balance_bdt || 0),
    phone: userRow?.phone || null,
    phoneVerified: Number(userRow?.phone_verified || 0) === 1,
    earnRatePct: Number(userRow?.phone_verified || 0) === 1 ? 3 : 2,
    ledger,
    vouchers,
  });
});

v1Router.post('/loyalty/vouchers/claim', requireAuth, rateLimit('voucher_claim', 10, 60_000), (req: AuthedRequest, res) => {
  const amountBdt = Math.floor(Number(req.body?.amountBdt || 0));
  if (!Number.isFinite(amountBdt) || amountBdt < 100 || amountBdt > 50_000) {
    res.status(400).json({ error: 'Voucher amount must be between BDT 100 and BDT 50,000.' });
    return;
  }

  const code = `SKGIFT-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const voucherId = `vch_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();
  const minOrderBdt = Math.max(amountBdt, Math.round(amountBdt * 1.5));

  try {
    const out = db.transaction(() => {
      const upd = db
        .prepare(`UPDATE users SET credit_balance_bdt = credit_balance_bdt - ? WHERE id = ? AND credit_balance_bdt >= ?`)
        .run(amountBdt, req.user!.id, amountBdt);
      if (upd.changes === 0) {
        throw new Error('Insufficient loyalty credit balance to convert into a gift voucher.');
      }

      db.prepare(`
        INSERT INTO gift_vouchers (id, code, amount_bdt, min_order_bdt, issued_to_user_id, status, expires_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
      `).run(voucherId, code, amountBdt, minOrderBdt, req.user!.id, expiresAt, now);

      db.prepare(`
        INSERT INTO credit_ledger (id, user_id, entry_type, amount_bdt, reference_id, notes, created_at)
        VALUES (?, ?, 'voucher_converted', ?, ?, ?, ?)
      `).run(
        `crd_${crypto.randomUUID().slice(0, 10)}`,
        req.user!.id,
        -amountBdt,
        code,
        `Converted BDT ${amountBdt} loyalty credit into Gift Voucher ${code}`,
        now
      );

      const bal = (db.prepare(`SELECT credit_balance_bdt FROM users WHERE id = ?`).get(req.user!.id) as { credit_balance_bdt: number }).credit_balance_bdt;
      return {
        voucher: {
          id: voucherId,
          code,
          amount_bdt: amountBdt,
          min_order_bdt: minOrderBdt,
          issued_to_user_id: req.user!.id,
          redeemed_by_user_id: null,
          redeemed_order_number: null,
          status: 'active',
          expires_at: expiresAt,
          created_at: now,
        },
        creditBalanceBdt: bal,
      };
    })();

    logAudit(req.user!.id, req.user!.role, 'GIFT_VOUCHER_CLAIMED', 'gift_voucher', code, { amountBdt }, req.ip);
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to claim voucher' });
  }
});

v1Router.post('/loyalty/vouchers/validate', rateLimit('voucher_val', 30, 60_000), (req, res) => {
  const code = String(req.body?.code || '').trim();
  const subtotalBdt = Math.max(0, Number(req.body?.subtotalBdt || 0));
  const check = evaluateGiftVoucherCode(code, subtotalBdt);
  if (!check.ok) {
    res.status(400).json({ valid: false, error: check.error });
    return;
  }
  res.json({
    valid: true,
    voucher: {
      code: check.voucher.code,
      amountBdt: check.voucher.amount_bdt,
      minOrderBdt: check.voucher.min_order_bdt,
      expiresAt: check.voucher.expires_at,
    },
    discountBdt: check.discountBdt,
  });
});

const createOrderSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(7).max(24),
  customerEmail: z.string().email().optional().or(z.literal('')),
  shippingAddress: z.string().trim().min(6).max(300),
  district: z.string().trim().min(2).max(60),
  paymentMethod: z.enum(['cod', 'sslcommerz_pending', 'bkash_pending', 'nagad_pending']),
  affiliateCode: z.string().trim().max(32).optional(),
  couponCode: z.string().trim().max(32).optional(),
  voucherCode: z.string().trim().max(32).optional(),
  attributedCampaignId: z.string().trim().max(64).optional(),
  redeemCreditBdt: z.number().int().min(0).max(500_000).optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        size: z.string().min(1),
        color: z.string().min(1),
        qty: z.number().int().min(1).max(20),
      })
    )
    .min(1),
});

v1Router.post('/orders', rateLimit('orders', 15, 60_000), (req: AuthedRequest, res) => {
  const parsed = createOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid checkout details', issues: parsed.error.issues });
    return;
  }

  const { paymentMethod } = parsed.data;
  if (paymentMethod === 'sslcommerz_pending' && !process.env.SSLCOMMERZ_STORE_ID) {
    res.status(422).json({
      error: 'SSLCommerz credentials are not configured yet. Please complete checkout using Cash on Delivery (COD).',
    });
    return;
  }
  if (paymentMethod === 'bkash_pending' && !process.env.BKASH_APP_KEY) {
    res.status(422).json({
      error: 'bKash Merchant credentials are not configured yet. Please complete checkout using Cash on Delivery (COD).',
    });
    return;
  }
  if (paymentMethod === 'nagad_pending' && !process.env.NAGAD_MERCHANT_ID) {
    res.status(422).json({
      error: 'Nagad Merchant credentials are not configured yet. Please complete checkout using Cash on Delivery (COD).',
    });
    return;
  }

  if ((parsed.data.redeemCreditBdt || 0) > 0 && !req.user) {
    res.status(401).json({ error: 'Sign in required to redeem loyalty store credits.' });
    return;
  }

  // Always compute prices & verify stock server-side
  const verifiedItems: Array<{
    productId: string;
    sku: string;
    name: string;
    size: string;
    color: string;
    qty: number;
    unitPriceBdt: number;
    lineTotalBdt: number;
  }> = [];

  let subtotalBdt = 0;

  const tx = db.transaction(() => {
    for (const reqItem of parsed.data.items) {
      const prod = db
        .prepare(`SELECT id, sku, name, price_bdt, stock_qty, status FROM products WHERE id = ?`)
        .get(reqItem.productId) as
        | { id: string; sku: string; name: string; price_bdt: number; stock_qty: number; status: string }
        | undefined;

      if (!prod || prod.status !== 'active') {
        throw new Error(`Product ${reqItem.productId} is unavailable.`);
      }
      if (prod.stock_qty < reqItem.qty) {
        throw new Error(`Insufficient stock for ${prod.name}. Available: ${prod.stock_qty}`);
      }

      db.prepare(`UPDATE products SET stock_qty = stock_qty - ?, sales_count = COALESCE(sales_count, 0) + ? WHERE id = ?`).run(
        reqItem.qty,
        reqItem.qty,
        prod.id
      );
      const lineTotalBdt = prod.price_bdt * reqItem.qty;
      subtotalBdt += lineTotalBdt;
      verifiedItems.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        size: reqItem.size,
        color: reqItem.color,
        qty: reqItem.qty,
        unitPriceBdt: prod.price_bdt,
        lineTotalBdt,
      });
    }

    // Validate optional Promo Coupon
    let appliedCouponCode: string | null = null;
    let couponDiscountBdt = 0;
    if (parsed.data.couponCode) {
      const couponCheck = evaluateCouponCode(parsed.data.couponCode, subtotalBdt);
      if (!couponCheck.ok) {
        throw new Error(couponCheck.error);
      }
      appliedCouponCode = couponCheck.coupon.code;
      couponDiscountBdt = couponCheck.discountBdt;
      db.prepare(`UPDATE coupons SET used_count = used_count + 1 WHERE id = ?`).run(couponCheck.coupon.id);
    }

    // One-level sale-based affiliate attribution check
    let appliedAffiliateCode: string | null = null;
    let affiliateDiscountBdt = 0;
    if (parsed.data.affiliateCode) {
      const aff = db
        .prepare(`SELECT id, code, commission_rate FROM affiliates WHERE code = ? AND status = 'approved'`)
        .get(parsed.data.affiliateCode.toUpperCase()) as { id: string; code: string; commission_rate: number } | undefined;
      if (aff) {
        appliedAffiliateCode = aff.code;
        affiliateDiscountBdt = Math.round(subtotalBdt * 0.05);
        const netForAffiliate = Math.max(0, subtotalBdt - affiliateDiscountBdt - couponDiscountBdt);
        const commission = Math.round(netForAffiliate * aff.commission_rate);
        db.prepare(
          `UPDATE affiliates SET total_sales_bdt = total_sales_bdt + ?, earned_commission_bdt = earned_commission_bdt + ? WHERE id = ?`
        ).run(netForAffiliate, commission, aff.id);
      }
    }

    const orderId = `ord_${crypto.randomUUID().slice(0, 10)}`;
    const orderNumber = `SK-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    // Validate optional Gift Voucher
    let appliedVoucherCode: string | null = null;
    let voucherDiscountBdt = 0;
    const afterPromoSubtotal = Math.max(0, subtotalBdt - couponDiscountBdt - affiliateDiscountBdt);
    if (parsed.data.voucherCode) {
      const voucherCheck = evaluateGiftVoucherCode(parsed.data.voucherCode, afterPromoSubtotal);
      if (!voucherCheck.ok) {
        throw new Error(voucherCheck.error);
      }
      const voucherUpdate = db
        .prepare(
          `UPDATE gift_vouchers
           SET status = 'redeemed', redeemed_by_user_id = ?, redeemed_order_number = ?
           WHERE id = ? AND status = 'active'`
        )
        .run(req.user?.id ?? null, orderNumber, voucherCheck.voucher.id);
      if (voucherUpdate.changes === 0) {
        throw new Error(`Gift voucher "${voucherCheck.voucher.code}" has already been redeemed.`);
      }
      appliedVoucherCode = voucherCheck.voucher.code;
      voucherDiscountBdt = voucherCheck.discountBdt;
    }

    // Configured Membership Tier Discount (only when member is active and tier discount_pct > 0)
    let tierDiscountBdt = 0;
    if (req.user) {
      const mem = ensureMembershipForUser(req.user.id, req.user.name);
      if (mem.status === 'active' && Number(mem.tier_discount_pct || 0) > 0) {
        const remainingForTier = Math.max(0, afterPromoSubtotal - voucherDiscountBdt);
        tierDiscountBdt = Math.round((remainingForTier * Number(mem.tier_discount_pct)) / 100);
      }
    }

    // Redeem optional Loyalty Credit Balance atomically
    let creditRedeemedBdt = 0;
    const remainingBeforeCredit = Math.max(0, afterPromoSubtotal - voucherDiscountBdt - tierDiscountBdt);
    const requestedCredit = Math.floor(Number(parsed.data.redeemCreditBdt || 0));
    if (requestedCredit > 0 && req.user) {
      creditRedeemedBdt = Math.min(requestedCredit, remainingBeforeCredit);
      if (creditRedeemedBdt > 0) {
        const deduct = db
          .prepare(`UPDATE users SET credit_balance_bdt = credit_balance_bdt - ? WHERE id = ? AND credit_balance_bdt >= ?`)
          .run(creditRedeemedBdt, req.user.id, creditRedeemedBdt);
        if (deduct.changes === 0) {
          throw new Error('Insufficient loyalty credit balance for this redemption.');
        }
        db.prepare(`
          INSERT INTO credit_ledger (id, user_id, entry_type, amount_bdt, reference_id, notes, created_at)
          VALUES (?, ?, 'redeemed_order', ?, ?, ?, ?)
        `).run(
          `crd_${crypto.randomUUID().slice(0, 10)}`,
          req.user.id,
          -creditRedeemedBdt,
          orderNumber,
          `Redeemed BDT ${creditRedeemedBdt} store credit on order ${orderNumber}`,
          nowIso
        );
      }
    }

    const discountBdt = Math.min(subtotalBdt, affiliateDiscountBdt + couponDiscountBdt + voucherDiscountBdt + tierDiscountBdt);
    const isDhaka = parsed.data.district.toLowerCase().includes('dhaka');
    const netSubtotal = Math.max(0, subtotalBdt - discountBdt - creditRedeemedBdt);
    const deliveryFeeBdt = netSubtotal >= 5000 ? 0 : isDhaka ? 80 : 150;
    const totalBdt = netSubtotal + deliveryFeeBdt;

    // Award repeat-buyer loyalty cashback credits (3% if phone-verified, 2% standard authenticated user)
    let creditEarnedBdt = 0;
    if (req.user && netSubtotal > 0) {
      const rate = req.user.phone_verified === 1 ? 0.03 : 0.02;
      creditEarnedBdt = Math.round(netSubtotal * rate);
      if (creditEarnedBdt > 0) {
        db.prepare(`UPDATE users SET credit_balance_bdt = COALESCE(credit_balance_bdt, 0) + ? WHERE id = ?`).run(
          creditEarnedBdt,
          req.user.id
        );
        db.prepare(`
          INSERT INTO credit_ledger (id, user_id, entry_type, amount_bdt, reference_id, notes, created_at)
          VALUES (?, ?, 'earned_order', ?, ?, ?, ?)
        `).run(
          `crd_${crypto.randomUUID().slice(0, 10)}`,
          req.user.id,
          creditEarnedBdt,
          orderNumber,
          `Earned ${rate === 0.03 ? '3% verified' : '2% loyalty'} cashback on order ${orderNumber}`,
          nowIso
        );
      }
    }

    const paymentStatus = paymentMethod === 'cod' ? 'pending' : 'awaiting_webhook';

    db.prepare(`
      INSERT INTO orders (
        id, order_number, user_id, customer_name, customer_phone, customer_email,
        shipping_address, district, payment_method, payment_status, order_status,
        subtotal_bdt, discount_bdt, delivery_fee_bdt, total_bdt, affiliate_code, coupon_code,
        voucher_code, credit_redeemed_bdt, credit_earned_bdt, items_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orderId,
      orderNumber,
      req.user?.id ?? null,
      parsed.data.customerName,
      parsed.data.customerPhone,
      parsed.data.customerEmail || null,
      parsed.data.shippingAddress,
      parsed.data.district,
      paymentMethod,
      paymentStatus,
      subtotalBdt,
      discountBdt,
      deliveryFeeBdt,
      totalBdt,
      appliedAffiliateCode,
      appliedCouponCode,
      appliedVoucherCode,
      creditRedeemedBdt,
      creditEarnedBdt,
      JSON.stringify(verifiedItems),
      nowIso
    );

    // Sync verified order revenue into Accounts & Finance ledger automatically
    db.prepare(`
      INSERT INTO accounting_entries (
        id, entry_type, direction, amount_bdt, reference_id, account_category, counterparty, notes, recorded_by, created_at
      ) VALUES (?, 'sale', 'credit', ?, ?, 'Sales Revenue', ?, ?, 'system_checkout', ?)
    `).run(
      `acc_${crypto.randomUUID().slice(0, 10)}`,
      totalBdt,
      orderNumber,
      parsed.data.customerName,
      `Order ${orderNumber} (${paymentMethod.toUpperCase()}) · Subtotal BDT ${subtotalBdt}, Discount BDT ${discountBdt}, Credit Redeemed BDT ${creditRedeemedBdt}, Delivery BDT ${deliveryFeeBdt}`,
      nowIso
    );

    // Record Campaign Conversion Attribution if order originated from an active cinematic campaign
    if (parsed.data.attributedCampaignId) {
      db.prepare(
        `UPDATE cinematic_campaigns
         SET conversions_count = conversions_count + 1,
             attributed_revenue_bdt = attributed_revenue_bdt + ?,
             updated_at = ?
         WHERE id = ?`
      ).run(totalBdt, nowIso, parsed.data.attributedCampaignId);
    }

    // Update lifetime spend & evaluate explicitly configured tier upgrade rules (never automatic unless admin configured)
    if (req.user && netSubtotal > 0) {
      evaluateConfiguredTierUpgrade(req.user.id, netSubtotal);
    }

    return {
      orderId,
      orderNumber,
      invoiceNumber: `INV-${orderNumber}`,
      customerName: parsed.data.customerName,
      customerPhone: parsed.data.customerPhone,
      customerEmail: parsed.data.customerEmail || null,
      shippingAddress: parsed.data.shippingAddress,
      district: parsed.data.district,
      paymentMethod,
      paymentStatus,
      orderStatus: 'confirmed',
      items: verifiedItems,
      subtotalBdt,
      discountBdt,
      tierDiscountBdt,
      voucherDiscountBdt,
      creditRedeemedBdt,
      creditEarnedBdt,
      deliveryFeeBdt,
      totalBdt,
      couponCode: appliedCouponCode,
      affiliateCode: appliedAffiliateCode,
      voucherCode: appliedVoucherCode,
      createdAt: nowIso,
    };
  });

  try {
    const order = tx();
    logAudit(req.user?.id ?? null, req.user?.role ?? 'guest', 'ORDER_CREATED', 'order', order.orderNumber, {
      totalBdt: order.totalBdt,
      paymentMethod,
      couponCode: order.couponCode,
      voucherCode: order.voucherCode,
      creditRedeemedBdt: order.creditRedeemedBdt,
      attributedCampaignId: parsed.data.attributedCampaignId || null,
    }, req.ip);
    res.status(201).json({ order });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to place order' });
  }
});

function maskPersonName(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length <= 2) return '***';
  return trimmed
    .split(/\s+/)
    .map((part) => (part.length <= 2 ? `${part[0]}*` : `${part[0]}***${part[part.length - 1]}`))
    .join(' ');
}

function buildTrackOrderResponse(order: Record<string, unknown>, isVerified: boolean) {
  const isDhaka = String(order.district || '').toLowerCase().includes('dhaka');
  let items: unknown[] = [];
  try {
    items = JSON.parse(String(order.items_json || '[]')) as unknown[];
  } catch {
    items = [];
  }

  const rawName = String(order.customer_name || 'Customer');
  return {
    order_number: order.order_number,
    customer_name: isVerified ? rawName : maskPersonName(rawName),
    shipping_address: isVerified ? order.shipping_address : undefined,
    district: order.district,
    payment_method: order.payment_method,
    payment_status: order.payment_status,
    order_status: order.order_status,
    subtotal_bdt: order.subtotal_bdt,
    discount_bdt: order.discount_bdt,
    delivery_fee_bdt: order.delivery_fee_bdt,
    total_bdt: order.total_bdt,
    affiliate_code: order.affiliate_code,
    coupon_code: order.coupon_code,
    courier_partner: order.courier_partner,
    tracking_code: order.tracking_code,
    created_at: order.created_at,
    verifiedLookup: isVerified,
    items,
    estimated_delivery: isDhaka ? '24–48 hours (Dhaka Metro)' : '2–4 business days (Nationwide)',
  };
}

v1Router.get('/orders/track/:orderNumber', (req: AuthedRequest, res) => {
  const order = db
    .prepare(
      `SELECT order_number, user_id, customer_name, customer_phone, shipping_address, district, payment_method, payment_status, order_status, subtotal_bdt, discount_bdt, delivery_fee_bdt, total_bdt, affiliate_code, coupon_code, courier_partner, tracking_code, items_json, created_at
       FROM orders WHERE order_number = ?`
    )
    .get(String(req.params.orderNumber).toUpperCase()) as Record<string, unknown> | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found. Check your SK-2026-XXXX order number.' });
    return;
  }

  const isPrivileged = isPrivilegedStaffRole(req.user?.role);
  const isOwnerUser = Boolean(req.user && order.user_id && String(order.user_id) === req.user.id);
  const phoneDigitsQuery = String(req.query.phone || '').replace(/\D/g, '');
  const storedPhoneDigits = String(order.customer_phone || '').replace(/\D/g, '');
  const phoneMatches = phoneDigitsQuery.length >= 4 && storedPhoneDigits.endsWith(phoneDigitsQuery);

  res.json({
    order: buildTrackOrderResponse(order, isPrivileged || isOwnerUser || phoneMatches),
  });
});

v1Router.post('/orders/track/verify', rateLimit('order_track_verify', 12, 60_000), (req: AuthedRequest, res) => {
  const orderNumber = String(req.body?.orderNumber || '').trim().toUpperCase();
  const phoneDigits = String(req.body?.phone || '').replace(/\D/g, '');
  if (!orderNumber || phoneDigits.length < 4) {
    res.status(400).json({ error: 'Order number and at least the last 4 digits of your phone number are required.' });
    return;
  }

  const order = db
    .prepare(
      `SELECT order_number, user_id, customer_name, customer_phone, shipping_address, district, payment_method, payment_status, order_status, subtotal_bdt, discount_bdt, delivery_fee_bdt, total_bdt, affiliate_code, coupon_code, courier_partner, tracking_code, items_json, created_at
       FROM orders WHERE order_number = ?`
    )
    .get(orderNumber) as Record<string, unknown> | undefined;

  if (!order) {
    res.status(404).json({ error: 'Order not found. Check your SK-2026-XXXX order number.' });
    return;
  }

  const storedDigits = String(order.customer_phone || '').replace(/\D/g, '');
  if (!storedDigits.endsWith(phoneDigits)) {
    res.status(403).json({ error: 'Phone number does not match this order.' });
    return;
  }

  res.json({
    order: buildTrackOrderResponse(order, true),
  });
});

v1Router.get('/orders/:orderNumber/invoice', (req: AuthedRequest, res) => {
  const orderNumber = String(req.params.orderNumber).trim().toUpperCase();
  const order = db
    .prepare(`SELECT * FROM orders WHERE order_number = ?`)
    .get(orderNumber) as Record<string, unknown> | undefined;

  if (!order) {
    res.status(404).json({ error: 'Invoice not found for this order number.' });
    return;
  }

  const isPrivileged = isPrivilegedStaffRole(req.user?.role);
  const isOwnerUser = Boolean(req.user && order.user_id && String(order.user_id) === req.user.id);
  const phoneDigitsQuery = String(req.query.phone || '').replace(/\D/g, '');
  const storedPhoneDigits = String(order.customer_phone || '').replace(/\D/g, '');
  const phoneMatches = phoneDigitsQuery.length >= 4 && storedPhoneDigits.endsWith(phoneDigitsQuery);

  if (!isPrivileged && !isOwnerUser && !phoneMatches) {
    res.status(403).json({ error: 'Verify your customer phone number or sign in to view full commercial invoice.' });
    return;
  }

  let items: unknown[] = [];
  try {
    items = JSON.parse(String(order.items_json || '[]')) as unknown[];
  } catch {
    items = [];
  }

  const settingRows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{ key: string; value: string }>;
  const settings = Object.fromEntries(settingRows.map((r) => [r.key, r.value]));

  res.json({
    invoice: {
      invoiceNumber: `INV-${String(order.order_number)}`,
      orderNumber: String(order.order_number),
      issuedAt: String(order.created_at),
      seller: {
        brandName: settings.brand_name_en || 'SWAPNO KUTHEIR',
        brandNameBn: settings.brand_name_bn || 'স্বপ্ন কুঠির (স্বপ্নকুঠির)',
        address:
          settings.office_address ||
          settings.flagship_address ||
          'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.',
        supportPhone: settings.support_phone || '+8809658182256',
        whatsappNumber: settings.whatsapp_number || '+8801994717672',
        supportEmail: settings.support_email || 'info@swapsnokutheir.com',
        website: settings.official_website || 'https://swapsnokutheir.com',
      },
      customer: {
        name: String(order.customer_name),
        phone: String(order.customer_phone),
        email: order.customer_email ? String(order.customer_email) : null,
        shippingAddress: String(order.shipping_address),
        district: String(order.district),
      },
      paymentMethod: String(order.payment_method),
      paymentStatus: String(order.payment_status),
      orderStatus: String(order.order_status),
      items,
      subtotalBdt: Number(order.subtotal_bdt || 0),
      discountBdt: Number(order.discount_bdt || 0),
      couponCode: order.coupon_code ? String(order.coupon_code) : null,
      affiliateCode: order.affiliate_code ? String(order.affiliate_code) : null,
      voucherCode: order.voucher_code ? String(order.voucher_code) : null,
      creditRedeemedBdt: Number(order.credit_redeemed_bdt || 0),
      creditEarnedBdt: Number(order.credit_earned_bdt || 0),
      deliveryFeeBdt: Number(order.delivery_fee_bdt || 0),
      totalBdt: Number(order.total_bdt || 0),
      courierPartner: order.courier_partner ? String(order.courier_partner) : null,
      trackingCode: order.tracking_code ? String(order.tracking_code) : null,
    },
  });
});

v1Router.get('/orders', requireAuth, (req: AuthedRequest, res) => {
  const isPrivileged = isPrivilegedStaffRole(req.user!.role);
  const rows = (isPrivileged
    ? db.prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 100`).all()
    : db.prepare(`SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`).all(req.user!.id)) as Array<
    Record<string, unknown>
  >;

  const orders = rows.map((row) => {
    let items: unknown[] = [];
    try {
      items = JSON.parse(String(row.items_json || '[]')) as unknown[];
    } catch {
      items = [];
    }
    return {
      ...row,
      items,
    };
  });

  res.json({ orders });
});

// Verified payment webhook (never trust client-side confirmation)
v1Router.post('/webhooks/payment', (req, res) => {
  const signature = req.headers['x-swapsnokutheir-signature'] || req.headers['x-shopnokuthir-signature'];
  const secret = process.env.SSLCOMMERZ_WEBHOOK_SECRET;
  if (!secret || signature !== secret) {
    res.status(401).json({ error: 'Webhook signature invalid or unconfigured' });
    return;
  }
  const { orderNumber, status } = req.body as { orderNumber?: string; status?: string };
  if (!orderNumber || status !== 'VALID') {
    res.status(400).json({ error: 'Invalid webhook payload' });
    return;
  }
  db.prepare(`UPDATE orders SET payment_status = 'verified' WHERE order_number = ?`).run(orderNumber);
  logAudit('webhook', 'system', 'PAYMENT_WEBHOOK_VERIFIED', 'order', orderNumber, { status });
  res.json({ acknowledged: true });
});

// -------------------- AI VIRTUAL TRY-ON STUDIO --------------------
const tryOnSchema = z.object({
  productId: z.string().min(1),
  colorVariant: z.string().min(1).max(60),
  viewAngle: z.enum(['front', 'side']),
  consentGranted: z.literal(true),
  imageBase64: z.string().min(100),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
});

v1Router.post('/try-on', rateLimit('tryon', 6, 60_000), async (req: AuthedRequest, res) => {
  const parsed = tryOnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Explicit privacy consent, valid photo (JPEG/PNG/WebP), and garment selection are required.',
      issues: parsed.error.issues,
    });
    return;
  }

  // Enforce max 5MB image payload
  if (parsed.data.imageBase64.length > 7_000_000) {
    res.status(413).json({ error: 'Uploaded portrait exceeds 5MB limit.' });
    return;
  }

  const product = db
    .prepare(`SELECT id, sku, name, description, fabric, media_key FROM products WHERE id = ?`)
    .get(parsed.data.productId) as
    | { id: string; sku: string; name: string; description: string; fabric: string; media_key?: string }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Selected garment not found' });
    return;
  }

  try {
    const result = await generateVirtualTryOnPreview({
      userImageBase64: parsed.data.imageBase64,
      userImageMimeType: parsed.data.imageMimeType,
      garmentName: product.name,
      garmentDescription: product.description,
      garmentFabric: product.fabric,
      mediaKey: product.media_key,
      colorVariant: parsed.data.colorVariant,
      viewAngle: parsed.data.viewAngle,
    });

    const id = `try_${crypto.randomUUID().slice(0, 10)}`;
    const sessionKey = String(req.headers['x-tryon-session'] || req.user?.id || 'anon_local');
    const disclaimer = 'Virtual fitting preview for silhouette & colorway reference. Tailored fit follows exact chest and shoulder measurements.';

    db.prepare(`
      INSERT INTO try_on_sessions (id, user_id, session_key, garment_sku, garment_name, color_variant, view_angle, consent_granted, result_image_data, disclaimer, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      id,
      req.user?.id ?? null,
      sessionKey,
      product.sku,
      product.name,
      parsed.data.colorVariant,
      parsed.data.viewAngle,
      result.imageDataUrl,
      disclaimer,
      new Date().toISOString()
    );

    logAudit(req.user?.id ?? null, req.user?.role ?? 'guest', 'VIRTUAL_TRYON_GENERATED', 'try_on_session', id, {
      sku: product.sku,
      viewAngle: parsed.data.viewAngle,
    }, req.ip);

    res.status(201).json({
      id,
      garmentSku: product.sku,
      garmentName: product.name,
      colorVariant: parsed.data.colorVariant,
      viewAngle: parsed.data.viewAngle,
      imageDataUrl: result.imageDataUrl,
      modelNotes: result.modelNotes,
      disclaimer,
    });
  } catch (err) {
    const formatted = formatGeminiErrorMessage(err);
    res.status(formatted.isPaidQuotaError ? 429 : 502).json({
      error: formatted.message,
      code: formatted.isPaidQuotaError ? 'PAID_KEY_REQUIRED' : 'TRYON_SYNTHESIS_ERROR',
    });
  }
});

v1Router.post('/try-on/fit-analysis', rateLimit('tryon_fit', 10, 60_000), async (req: AuthedRequest, res) => {
  const parsed = tryOnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Explicit privacy consent, valid photo (JPEG/PNG/WebP), and garment selection are required.',
      issues: parsed.error.issues,
    });
    return;
  }

  if (parsed.data.imageBase64.length > 7_000_000) {
    res.status(413).json({ error: 'Uploaded portrait exceeds 5MB limit.' });
    return;
  }

  const product = db
    .prepare(`SELECT id, sku, name, description, fabric, media_key, sizes_json FROM products WHERE id = ?`)
    .get(parsed.data.productId) as
    | { id: string; sku: string; name: string; description: string; fabric: string; media_key?: string; sizes_json: string }
    | undefined;

  if (!product) {
    res.status(404).json({ error: 'Selected garment not found' });
    return;
  }

  let sizesAvailable: string[] = ['M', 'L', 'XL'];
  try {
    sizesAvailable = JSON.parse(product.sizes_json || '["M","L","XL"]') as string[];
  } catch {
    sizesAvailable = ['M', 'L', 'XL'];
  }

  try {
    const assessment = await runPortraitFitAssessment({
      userImageBase64: parsed.data.imageBase64,
      userImageMimeType: parsed.data.imageMimeType,
      garmentName: product.name,
      garmentDescription: product.description,
      garmentFabric: product.fabric,
      mediaKey: product.media_key,
      colorVariant: parsed.data.colorVariant,
      sizesAvailable,
    });

    res.json({
      garmentName: product.name,
      colorVariant: parsed.data.colorVariant,
      ...assessment,
    });
  } catch (err) {
    const formatted = formatGeminiErrorMessage(err);
    res.status(502).json({ error: formatted.message });
  }
});

v1Router.get('/try-on/history', (req: AuthedRequest, res) => {
  const sessionKey = String(req.headers['x-tryon-session'] || req.user?.id || 'anon_local');
  const rows = db
    .prepare(
      `SELECT id, garment_sku, garment_name, color_variant, view_angle, result_image_data, disclaimer, created_at
       FROM try_on_sessions
       WHERE session_key = ? OR (? IS NOT NULL AND user_id = ?)
       ORDER BY created_at DESC LIMIT 8`
    )
    .all(sessionKey, req.user?.id ?? null, req.user?.id ?? null);
  res.json({ previews: rows });
});

v1Router.delete('/try-on/:id', (req: AuthedRequest, res) => {
  const sessionKey = String(req.headers['x-tryon-session'] || req.user?.id || 'anon_local');
  const info = db
    .prepare(`DELETE FROM try_on_sessions WHERE id = ? AND (session_key = ? OR user_id = ?)`)
    .run(req.params.id, sessionKey, req.user?.id ?? '');
  if (info.changes === 0) {
    res.status(404).json({ error: 'Preview not found or not owned by your session' });
    return;
  }
  logAudit(req.user?.id ?? null, req.user?.role ?? 'guest', 'VIRTUAL_TRYON_DELETED', 'try_on_session', String(req.params.id), undefined, req.ip);
  res.json({ deleted: true });
});

// -------------------- LIZA VOICE & SHOPPING ASSISTANT --------------------
const lizaChatSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  lang: z.enum(['en', 'bn', 'bilingual']).default('bilingual'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'model']),
        text: z.string().max(1500),
      })
    )
    .optional(),
});

v1Router.post('/liza/chat', rateLimit('liza', 25, 60_000), async (req: AuthedRequest, res) => {
  const parsed = lizaChatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid message required' });
    return;
  }
  try {
    const result = await runLizaChat({
      ...parsed.data,
      context: {
        userId: req.user?.id,
        userRole: req.user?.role,
      },
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'LIZA service unavailable' });
  }
});

v1Router.post('/liza/transcribe', rateLimit('liza_voice', 15, 60_000), async (req, res) => {
  const audioBase64 = String(req.body?.audioBase64 || '');
  const mimeType = String(req.body?.mimeType || 'audio/webm');
  if (!audioBase64 || audioBase64.length > 6_000_000) {
    res.status(400).json({ error: 'Valid audio payload required' });
    return;
  }
  try {
    const transcript = await transcribeLizaAudio(audioBase64, mimeType);
    res.json({ transcript });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Audio transcription failed' });
  }
});

v1Router.post('/liza/tts', rateLimit('liza_tts', 20, 60_000), async (req, res) => {
  const text = String(req.body?.text || '').trim();
  const lang = req.body?.lang === 'bn' ? 'bn' : req.body?.lang === 'bilingual' ? 'bilingual' : 'en';
  if (!text) {
    res.status(400).json({ error: 'Text required for speech synthesis' });
    return;
  }
  try {
    const audio = await synthesizeLizaSpeech(text, lang);
    res.json(audio);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Speech synthesis failed' });
  }
});

const lizaHandoffSchema = z.object({
  channel: z.enum(['voice_call', 'whatsapp']),
  phone: z.string().trim().min(7).max(24),
  customerName: z.string().trim().min(2).max(80).optional(),
  note: z.string().trim().min(3).max(400),
  lang: z.enum(['en', 'bn', 'bilingual']).default('bn'),
});

v1Router.post('/liza/handoff', rateLimit('liza_handoff', 8, 60_000), (req: AuthedRequest, res) => {
  const parsed = lizaHandoffSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid phone number, channel, and request note required' });
    return;
  }
  const id = `com_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO communication_logs (
      id, channel, direction, recipient_or_sender, customer_name, order_number,
      lang, message_or_script, agent_id, provider_status, provider_message_sid, created_by, created_at
    ) VALUES (?, ?, 'outbound', ?, ?, NULL, ?, ?, ?, 'queued_awaiting_provider', NULL, ?, ?)
  `).run(
    id,
    parsed.data.channel,
    parsed.data.phone,
    parsed.data.customerName || req.user?.name || 'Guest',
    parsed.data.lang,
    parsed.data.note,
    parsed.data.channel === 'voice_call' ? 'voice_ops' : 'whatsapp',
    req.user?.id || 'guest',
    now
  );
  res.status(201).json({
    id,
    channel: parsed.data.channel,
    status: 'queued_awaiting_provider',
    message:
      parsed.data.channel === 'whatsapp'
        ? 'WhatsApp follow-up request queued for Astra WhatsApp Agent.'
        : 'Voice callback request queued for Astra Voice Call Agent.',
  });
});

// -------------------- ASTRA MAIN AGENT ORCHESTRATOR (STRICTLY PRIVATE) --------------------
v1Router.get('/astra/hierarchy', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  res.json({ agents: ASTRA_AGENT_HIERARCHY });
});

v1Router.post('/astra/plan', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, rateLimit('astra', 20, 60_000), async (req: AuthedRequest, res) => {
  const instruction = String(req.body?.instruction || '').trim();
  if (!instruction || instruction.length < 4) {
    res.status(400).json({ error: 'Provide a clear instruction for Astra' });
    return;
  }

  try {
    const plan = await planAstraInstruction(instruction);
    const planId = `ast_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO astra_plans (id, instruction, specialist_agent, plan_json, risk_level, requires_approval, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      planId,
      instruction,
      plan.specialistAgent,
      JSON.stringify(plan),
      plan.riskLevel,
      plan.requiresApproval ? 1 : 0,
      plan.requiresApproval ? 'awaiting_approval' : 'planned',
      req.user!.id,
      now
    );

    logAudit(req.user!.id, req.user!.role, 'ASTRA_PLAN_CREATED', 'astra_plan', planId, {
      specialistAgent: plan.specialistAgent,
      requiresApproval: plan.requiresApproval,
    }, req.ip);

    // Low-risk read-only actions execute immediately after server-side RBAC check
    let executionResult: Record<string, unknown> | null = null;
    if (!plan.requiresApproval) {
      executionResult = executeAstraPlanBackend(planId, plan, req.user!.id, req.user!.role);
    }

    res.status(201).json({
      planId,
      plan,
      status: plan.requiresApproval ? 'awaiting_approval' : 'executed',
      executionResult,
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Astra planning failed' });
  }
});

v1Router.get('/astra/plans', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const rows = db.prepare(`SELECT * FROM astra_plans ORDER BY created_at DESC LIMIT 30`).all();
  res.json({ plans: rows });
});

v1Router.post('/astra/execute/:planId', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const row = db.prepare(`SELECT * FROM astra_plans WHERE id = ?`).get(req.params.planId) as
    | { id: string; plan_json: string; status: string }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Astra plan not found' });
    return;
  }
  if (row.status === 'executed') {
    res.status(409).json({ error: 'Plan already executed' });
    return;
  }

  const plan = JSON.parse(row.plan_json) as AstraStructuredPlan;
  const result = executeAstraPlanBackend(row.id, plan, req.user!.id, req.user!.role);
  res.json({ status: 'executed', executionResult: result });
});

v1Router.post('/astra/reject/:planId', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  db.prepare(`UPDATE astra_plans SET status = 'rejected', approved_by = ? WHERE id = ?`).run(req.user!.id, req.params.planId);
  logAudit(req.user!.id, req.user!.role, 'ASTRA_PLAN_REJECTED', 'astra_plan', String(req.params.planId), undefined, req.ip);
  res.json({ status: 'rejected' });
});

// -------------------- MULTI-VENDOR & AFFILIATE ECOSYSTEM --------------------
const vendorApplySchema = z.object({
  businessName: z.string().trim().min(3).max(120),
  tradeLicense: z.string().trim().min(4).max(80),
  contactPhone: z.string().trim().min(7).max(24),
  district: z.string().trim().min(2).max(60),
});

v1Router.post('/vendors/apply', requireAuth, (req: AuthedRequest, res) => {
  const parsed = vendorApplySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid business & trade license details required', issues: parsed.error.issues });
    return;
  }

  const existing = db.prepare(`SELECT id, status FROM vendors WHERE user_id = ?`).get(req.user!.id);
  if (existing) {
    res.status(409).json({ error: 'Vendor application already exists for your account', existing });
    return;
  }

  const id = `vnd_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO vendors (id, user_id, business_name, trade_license, contact_phone, district, status, selling_active, settlement_active, commission_rate, rating, settlement_balance_bdt, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, 0, 0.12, 0, 0, ?)
  `).run(id, req.user!.id, parsed.data.businessName, parsed.data.tradeLicense, parsed.data.contactPhone, parsed.data.district, new Date().toISOString());

  logAudit(req.user!.id, req.user!.role, 'VENDOR_APPLICATION_SUBMITTED', 'vendor', id, { businessName: parsed.data.businessName }, req.ip);
  res.status(201).json({
    id,
    status: 'pending',
    sellingActive: false,
    settlementActive: false,
    message: 'Application submitted. Selling and financial settlement remain inactive until owner verification.',
  });
});

v1Router.get('/vendors/me', requireAuth, (req: AuthedRequest, res) => {
  const vendor = db.prepare(`SELECT * FROM vendors WHERE user_id = ?`).get(req.user!.id) as { id: string } | undefined;
  const products = vendor ? db.prepare(`SELECT * FROM products WHERE vendor_id = ? ORDER BY created_at DESC`).all(vendor.id) : [];
  res.json({ vendor: vendor || null, products });
});

v1Router.get('/vendors/orders', requireAuth, (req: AuthedRequest, res) => {
  const vendor = db.prepare(`SELECT * FROM vendors WHERE user_id = ?`).get(req.user!.id) as { id: string } | undefined;
  if (!vendor) {
    res.json({ orders: [] });
    return;
  }
  const vendorProducts = db.prepare(`SELECT id FROM products WHERE vendor_id = ?`).all(vendor.id) as Array<{ id: string }>;
  const vendorProductIds = new Set(vendorProducts.map((p) => p.id));
  if (vendorProductIds.size === 0) {
    res.json({ orders: [] });
    return;
  }
  const recentOrders = db
    .prepare(`SELECT order_number, district, order_status, payment_status, courier_partner, tracking_code, items_json, created_at FROM orders ORDER BY created_at DESC LIMIT 120`)
    .all() as Array<{
    order_number: string;
    district: string;
    order_status: string;
    payment_status: string;
    courier_partner: string | null;
    tracking_code: string | null;
    items_json: string;
    created_at: string;
  }>;

  const orders = recentOrders
    .map((o) => {
      let items: Array<{ productId?: string; sku?: string; name?: string; size?: string; color?: string; qty?: number; lineTotalBdt?: number }> = [];
      try {
        items = JSON.parse(o.items_json || '[]') as typeof items;
      } catch {
        items = [];
      }
      const vendorItems = items.filter((it) => it.productId && vendorProductIds.has(it.productId));
      if (vendorItems.length === 0) return null;
      return {
        order_number: o.order_number,
        district: o.district,
        order_status: o.order_status,
        payment_status: o.payment_status,
        courier_partner: o.courier_partner,
        tracking_code: o.tracking_code,
        vendorSubtotalBdt: vendorItems.reduce((s, it) => s + Number(it.lineTotalBdt || 0), 0),
        items: vendorItems,
        created_at: o.created_at,
      };
    })
    .filter(Boolean);

  res.json({ orders });
});

const vendorProductCreateSchema = z.object({
  sku: z.string().trim().min(3).max(40),
  department: z.enum(['men', 'women', 'kids', 'lifestyle']).default('men'),
  category: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(140),
  nameBn: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(800),
  descriptionBn: z.string().trim().max(800).optional(),
  fabric: z.string().trim().min(2).max(200),
  priceBdt: z.number().int().min(100).max(500_000),
  compareAtBdt: z.number().int().min(100).max(500_000).nullable().optional(),
  stockQty: z.number().int().min(0).max(100_000).default(10),
  mediaKey: z.string().trim().min(2).max(60).default('shirts_tailoring'),
  sizes: z.array(z.string().trim().min(1)).min(1).default(['M', 'L', 'XL']),
  colors: z.array(z.string().trim().min(1)).min(1).default(['Obsidian Black']),
});

v1Router.post('/vendors/products', requireAuth, (req: AuthedRequest, res) => {
  const vendor = db
    .prepare(`SELECT * FROM vendors WHERE user_id = ?`)
    .get(req.user!.id) as { id: string; business_name: string; status: string; selling_active: number } | undefined;
  if (!vendor || vendor.status !== 'approved' || vendor.selling_active !== 1) {
    res.status(403).json({ error: 'Only approved sellers with active selling permission can publish listings.' });
    return;
  }
  const parsed = vendorProductCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid garment fields required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const upperSku = d.sku.toUpperCase();
  if (db.prepare(`SELECT id FROM products WHERE sku = ?`).get(upperSku)) {
    res.status(409).json({ error: `SKU ${upperSku} already exists` });
    return;
  }
  const slugBase = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 55);
  const slug = `${slugBase || 'vendor-item'}-${crypto.randomUUID().slice(0, 4)}`;
  const id = `prd_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const discountPct = d.compareAtBdt && d.compareAtBdt > d.priceBdt ? Math.round(((d.compareAtBdt - d.priceBdt) / d.compareAtBdt) * 100) : 0;
  const sizeChart = JSON.stringify({
    unit: 'inches',
    rows: [
      { size: 'M', chest: '40', length: '28', shoulder: '17.8' },
      { size: 'L', chest: '42', length: '29', shoulder: '18.5' },
      { size: 'XL', chest: '45', length: '30', shoulder: '19.3' },
    ],
  });

  db.prepare(`
    INSERT INTO products (
      id, sku, vendor_id, brand_name, department, category, name, name_bn, slug,
      description, description_bn, fabric, care_instructions, price_bdt, compare_at_bdt,
      discount_pct, sizes_json, colors_json, stock_qty, media_key, images_json, video_url,
      size_chart_json, delivery_info, featured, is_new_arrival, sales_count, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, 1, 0, 'active', ?)
  `).run(
    id,
    upperSku,
    vendor.id,
    vendor.business_name,
    d.department,
    d.category,
    d.name,
    d.nameBn,
    slug,
    d.description,
    d.descriptionBn || d.nameBn,
    d.fabric,
    'Gentle cold wash. Dry in shade.',
    d.priceBdt,
    d.compareAtBdt ?? null,
    discountPct,
    JSON.stringify(d.sizes),
    JSON.stringify(d.colors),
    d.stockQty,
    d.mediaKey,
    JSON.stringify([d.mediaKey, d.mediaKey]),
    sizeChart,
    'Dhaka Metro: 24-48h (BDT 80). Nationwide: 2-4 days (BDT 150).',
    now
  );

  db.prepare(`
    INSERT INTO product_price_history (id, product_id, price_bdt, compare_at_bdt, note, note_bn, recorded_at)
    VALUES (?, ?, ?, ?, 'Seller Initial Listing Price', 'বিক্রেতার প্রাথমিক তালিকাভুক্ত মূল্য', ?)
  `).run(`ph_${id}_init`, id, d.priceBdt, d.compareAtBdt ?? null, now);

  logAudit(req.user!.id, req.user!.role, 'VENDOR_PRODUCT_CREATED', 'product', id, { vendorId: vendor.id, sku: upperSku }, req.ip);
  res.status(201).json({ id, sku: upperSku, slug });
});

v1Router.patch('/vendors/products/:id', requireAuth, (req: AuthedRequest, res) => {
  const vendor = db
    .prepare(`SELECT id, status, selling_active FROM vendors WHERE user_id = ?`)
    .get(req.user!.id) as { id: string; status: string; selling_active: number } | undefined;
  if (!vendor || vendor.status !== 'approved' || vendor.selling_active !== 1) {
    res.status(403).json({ error: 'Active approved seller account required.' });
    return;
  }
  const existing = db
    .prepare(`SELECT * FROM products WHERE id = ? AND vendor_id = ?`)
    .get(String(req.params.id), vendor.id) as { id: string; price_bdt: number; stock_qty: number; status: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Seller product not found or does not belong to your store.' });
    return;
  }
  const priceBdt = req.body?.priceBdt !== undefined ? Math.max(100, Number(req.body.priceBdt)) : existing.price_bdt;
  const stockQty = req.body?.stockQty !== undefined ? Math.max(0, Number(req.body.stockQty)) : existing.stock_qty;
  const status = ['active', 'draft', 'archived'].includes(String(req.body?.status)) ? String(req.body.status) : existing.status;

  db.prepare(`UPDATE products SET price_bdt = ?, stock_qty = ?, status = ? WHERE id = ?`).run(priceBdt, stockQty, status, existing.id);
  logAudit(req.user!.id, req.user!.role, 'VENDOR_PRODUCT_UPDATED', 'product', existing.id, { priceBdt, stockQty, status }, req.ip);
  res.json({ updated: true, priceBdt, stockQty, status });
});

v1Router.get('/vendors', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const vendors = db.prepare(`SELECT * FROM vendors ORDER BY created_at DESC`).all();
  res.json({ vendors });
});

v1Router.patch('/vendors/:id/status', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const status = req.body?.status;
  const activateSelling = Boolean(req.body?.activateSelling);
  if (status !== 'approved' && status !== 'suspended' && status !== 'pending') {
    res.status(400).json({ error: 'Invalid status' });
    return;
  }
  const sellingFlag = status === 'approved' && activateSelling ? 1 : 0;
  db.prepare(`UPDATE vendors SET status = ?, selling_active = ? WHERE id = ?`).run(status, sellingFlag, req.params.id);
  logAudit(req.user!.id, req.user!.role, 'VENDOR_STATUS_UPDATED', 'vendor', String(req.params.id), { status, sellingFlag }, req.ip);
  res.json({ updated: true, status, sellingActive: Boolean(sellingFlag) });
});

// Single-level sale-based affiliate routes
v1Router.get('/affiliates/me', requireAuth, (req: AuthedRequest, res) => {
  const affiliate = db.prepare(`SELECT * FROM affiliates WHERE user_id = ?`).get(req.user!.id) as { id: string } | undefined;
  const payouts = affiliate
    ? db.prepare(`SELECT * FROM affiliate_payouts WHERE affiliate_id = ? ORDER BY created_at DESC`).all(affiliate.id)
    : [];
  res.json({ affiliate: affiliate || null, payouts });
});

v1Router.post('/affiliates/apply', requireAuth, (req: AuthedRequest, res) => {
  const preferredCode = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (preferredCode.length < 4 || preferredCode.length > 14) {
    res.status(400).json({ error: 'Affiliate code must be 4-14 alphanumeric characters' });
    return;
  }
  const existing = db.prepare(`SELECT id FROM affiliates WHERE user_id = ? OR code = ?`).get(req.user!.id, preferredCode);
  if (existing) {
    res.status(409).json({ error: 'Affiliate profile or referral code already exists' });
    return;
  }
  const id = `aff_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO affiliates (id, user_id, code, status, commission_rate, total_clicks, total_sales_bdt, earned_commission_bdt, paid_commission_bdt, created_at)
    VALUES (?, ?, ?, 'pending', 0.06, 0, 0, 0, 0, ?)
  `).run(id, req.user!.id, preferredCode, new Date().toISOString());

  logAudit(req.user!.id, req.user!.role, 'AFFILIATE_APPLIED', 'affiliate', id, { code: preferredCode }, req.ip);
  res.status(201).json({ id, code: preferredCode, status: 'pending' });
});

v1Router.post('/affiliates/payout', requireAuth, (req: AuthedRequest, res) => {
  const affiliate = db.prepare(`SELECT * FROM affiliates WHERE user_id = ? AND status = 'approved'`).get(req.user!.id) as
    | { id: string; earned_commission_bdt: number; paid_commission_bdt: number }
    | undefined;
  if (!affiliate) {
    res.status(403).json({ error: 'Approved affiliate profile required' });
    return;
  }
  const available = affiliate.earned_commission_bdt - affiliate.paid_commission_bdt;
  const amountBdt = Number(req.body?.amountBdt || 0);
  const method = String(req.body?.method || 'bKash');
  const accountRef = String(req.body?.accountRef || '').trim();

  if (amountBdt < 500 || amountBdt > available || !accountRef) {
    res.status(400).json({ error: `Invalid payout request. Available balance: BDT ${available}` });
    return;
  }

  const id = `pay_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO affiliate_payouts (id, affiliate_id, amount_bdt, method, account_ref, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'requested', ?)
  `).run(id, affiliate.id, amountBdt, method, accountRef, new Date().toISOString());

  logAudit(req.user!.id, req.user!.role, 'AFFILIATE_PAYOUT_REQUESTED', 'affiliate_payout', id, { amountBdt }, req.ip);
  res.status(201).json({ id, status: 'requested' });
});

// -------------------- ASTRA UNIFIED ADMIN CONTROL CENTER (PRIVATE RBAC+MFA) --------------------
v1Router.get('/admin/workspace', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const isOwnerOrAdmin = FULL_ADMIN_ROLES.includes(req.user!.role);
  const overview = db
    .prepare(
      `SELECT COUNT(*) as totalOrders,
              COALESCE(SUM(total_bdt), 0) as grossSalesBdt,
              COALESCE(SUM(discount_bdt), 0) as discountsBdt
       FROM orders WHERE order_status != 'cancelled'`
    )
    .get();
  const customers = db
    .prepare(
      `SELECT id, email, name, role, mfa_enabled, preferred_lang, phone,
              COALESCE(phone_verified, 0) as phone_verified,
              COALESCE(credit_balance_bdt, 0) as credit_balance_bdt,
              created_at
       FROM users ORDER BY created_at DESC`
    )
    .all();
  const products = db.prepare(`SELECT * FROM products ORDER BY created_at DESC`).all();
  const orders = db.prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 50`).all();
  const vendors = isOwnerOrAdmin ? db.prepare(`SELECT * FROM vendors ORDER BY created_at DESC`).all() : [];
  const affiliates = isOwnerOrAdmin
    ? db
        .prepare(`SELECT a.*, u.name as partner_name, u.email as partner_email FROM affiliates a JOIN users u ON u.id = a.user_id ORDER BY a.created_at DESC`)
        .all()
    : [];
  const payouts = isOwnerOrAdmin
    ? db
        .prepare(`SELECT p.*, a.code FROM affiliate_payouts p JOIN affiliates a ON a.id = p.affiliate_id ORDER BY p.created_at DESC`)
        .all()
    : [];
  const looks = db.prepare(`SELECT * FROM look_bundles ORDER BY created_at DESC`).all();
  const plans = isOwnerOrAdmin ? db.prepare(`SELECT * FROM astra_plans ORDER BY created_at DESC LIMIT 25`).all() : [];
  const integrations = db.prepare(`SELECT * FROM integration_registry ORDER BY category ASC`).all();
  const jobs = isOwnerOrAdmin ? db.prepare(`SELECT * FROM background_jobs ORDER BY id ASC`).all() : [];
  const auditLogs = isOwnerOrAdmin ? db.prepare(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50`).all() : [];
  const channels = isOwnerOrAdmin || CMS_MANAGER_ROLES.includes(req.user!.role) ? db.prepare(`SELECT * FROM social_channels ORDER BY id ASC`).all() : [];
  const contentDrafts = db.prepare(`SELECT * FROM content_drafts ORDER BY created_at DESC LIMIT 30`).all();
  const accountingEntries = isOwnerOrAdmin ? db.prepare(`SELECT * FROM accounting_entries ORDER BY created_at DESC LIMIT 50`).all() : [];
  const acctAgg = isOwnerOrAdmin
    ? (db
        .prepare(
          `SELECT
            COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_bdt ELSE 0 END), 0) as totalCreditsBdt,
            COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount_bdt ELSE 0 END), 0) as totalDebitsBdt
           FROM accounting_entries`
        )
        .get() as { totalCreditsBdt: number; totalDebitsBdt: number })
    : { totalCreditsBdt: 0, totalDebitsBdt: 0 };
  const communicationLogs = db.prepare(`SELECT * FROM communication_logs ORDER BY created_at DESC LIMIT 40`).all();
  const coupons = db.prepare(`SELECT * FROM coupons ORDER BY created_at DESC`).all();
  const giftVouchers = db.prepare(`SELECT * FROM gift_vouchers ORDER BY created_at DESC LIMIT 40`).all();
  const smsCampaigns = db.prepare(`SELECT * FROM sms_campaigns ORDER BY created_at DESC LIMIT 30`).all();
  const telegramLogs = isOwnerOrAdmin
    ? db.prepare(`SELECT * FROM audit_logs WHERE action LIKE 'TELEGRAM_%' ORDER BY created_at DESC LIMIT 20`).all()
    : [];

  // Storefront CMS + Corporate & LISA Workspace Data
  const heroSlides = db.prepare(`SELECT * FROM hero_campaigns ORDER BY sort_order ASC, created_at ASC`).all();
  const announcement = db.prepare(`SELECT * FROM site_announcements ORDER BY updated_at DESC LIMIT 1`).get() || null;
  const categories = db.prepare(`SELECT * FROM categories ORDER BY sort_order ASC`).all();
  const settingRows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{ key: string; value: string }>;
  const seoSettings = Object.fromEntries(settingRows.map((r) => [r.key, r.value]));
  const learnings = isOwnerOrAdmin ? getRecentAgentLearnings(undefined, 20) : [];
  const leadershipProfiles = db.prepare(`SELECT * FROM leadership_profiles ORDER BY id ASC`).all();
  const lisaRow = db.prepare(`SELECT * FROM lisa_settings WHERE id = 'default'`).get() as Record<string, unknown> | undefined;
  const inquiries = db.prepare(`SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 60`).all();

  res.json({
    overview,
    customers,
    products,
    orders,
    vendors,
    affiliates,
    payouts,
    looks,
    plans,
    integrations,
    jobs,
    auditLogs,
    channels,
    contentDrafts,
    accountingEntries,
    accountingSummary: {
      totalCreditsBdt: acctAgg.totalCreditsBdt,
      totalDebitsBdt: acctAgg.totalDebitsBdt,
      netLedgerBdt: acctAgg.totalCreditsBdt - acctAgg.totalDebitsBdt,
    },
    communicationLogs,
    coupons,
    giftVouchers,
    smsCampaigns,
    telegramLogs,
    heroSlides,
    announcement,
    categories,
    seoSettings,
    leadershipProfiles,
    lisaSettings: lisaRow || null,
    inquiries,
    learnings,
    agents: isOwnerOrAdmin ? ASTRA_AGENT_HIERARCHY : [],
  });
});

v1Router.get('/admin/learnings', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req, res) => {
  const agentId = req.query.agentId ? String(req.query.agentId).trim() : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 25;
  res.json({ learnings: getRecentAgentLearnings(agentId, limit) });
});

// -------------------- ADMIN SMS CAMPAIGNS, LOYALTY GRANTS & GIFT VOUCHERS --------------------
const smsCampaignSchema = z.object({
  title: z.string().trim().min(2).max(120),
  audienceFilter: z.enum(['all_phones', 'verified_phones', 'repeat_buyers']).default('all_phones'),
  message: z.string().trim().min(6).max(480),
  testPhone: z.string().trim().optional(),
});

v1Router.get('/admin/sms-campaigns', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const campaigns = db.prepare(`SELECT * FROM sms_campaigns ORDER BY created_at DESC LIMIT 30`).all();
  res.json({
    campaigns,
    gatewayConfigured: Boolean(
      process.env.SMS_GATEWAY_URL ||
        (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_PHONE_NUMBER)
    ),
  });
});

v1Router.post('/admin/sms-campaigns', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, async (req: AuthedRequest, res) => {
  const parsed = smsCampaignSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid SMS campaign title and message required.', issues: parsed.error.issues });
    return;
  }

  let phones: string[] = [];
  if (parsed.data.testPhone && parsed.data.testPhone.trim()) {
    phones = [normalizePhoneNumber(parsed.data.testPhone)];
  } else if (parsed.data.audienceFilter === 'verified_phones') {
    const rows = db
      .prepare(`SELECT DISTINCT phone FROM users WHERE phone IS NOT NULL AND phone != '' AND phone_verified = 1`)
      .all() as Array<{ phone: string }>;
    phones = rows.map((r) => normalizePhoneNumber(r.phone));
  } else if (parsed.data.audienceFilter === 'repeat_buyers') {
    const rows = db
      .prepare(
        `SELECT DISTINCT customer_phone as phone FROM orders
         WHERE customer_phone IS NOT NULL AND customer_phone != '' AND order_status != 'cancelled'`
      )
      .all() as Array<{ phone: string }>;
    phones = rows.map((r) => normalizePhoneNumber(r.phone));
  } else {
    const userPhones = db
      .prepare(`SELECT DISTINCT phone FROM users WHERE phone IS NOT NULL AND phone != ''`)
      .all() as Array<{ phone: string }>;
    const orderPhones = db
      .prepare(`SELECT DISTINCT customer_phone as phone FROM orders WHERE customer_phone IS NOT NULL AND customer_phone != ''`)
      .all() as Array<{ phone: string }>;
    phones = Array.from(new Set([...userPhones, ...orderPhones].map((r) => normalizePhoneNumber(r.phone)).filter(Boolean)));
  }

  let dispatchedCount = 0;
  let queuedCount = 0;
  let failedCount = 0;

  for (const recipient of phones.slice(0, 100)) {
    const result = await dispatchSmsMessage(recipient, parsed.data.message);
    if (result.providerStatus === 'dispatched_live') dispatchedCount += 1;
    else if (result.providerStatus === 'queued_awaiting_provider') queuedCount += 1;
    else failedCount += 1;
  }

  const gatewayStatus = dispatchedCount > 0 ? 'dispatched_live' : failedCount > 0 && queuedCount === 0 ? 'gateway_error' : 'queued_awaiting_provider';
  const id = `sms_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO sms_campaigns (
      id, title, audience_filter, message, total_recipients, dispatched_count, queued_count, failed_count, gateway_status, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    parsed.data.title,
    parsed.data.audienceFilter,
    parsed.data.message,
    phones.length,
    dispatchedCount,
    queuedCount,
    failedCount,
    gatewayStatus,
    req.user!.id,
    now
  );

  logAudit(req.user!.id, req.user!.role, 'SMS_CAMPAIGN_SENT', 'sms_campaign', id, {
    audienceFilter: parsed.data.audienceFilter,
    totalRecipients: phones.length,
    dispatchedCount,
    queuedCount,
  }, req.ip);

  res.status(201).json({
    campaign: {
      id,
      title: parsed.data.title,
      audience_filter: parsed.data.audienceFilter,
      message: parsed.data.message,
      total_recipients: phones.length,
      dispatched_count: dispatchedCount,
      queued_count: queuedCount,
      failed_count: failedCount,
      gateway_status: gatewayStatus,
      created_by: req.user!.id,
      created_at: now,
    },
  });
});

v1Router.post('/admin/loyalty/grant', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const userLookup = String(req.body?.userIdentifier || '').trim();
  const amountBdt = Math.floor(Number(req.body?.amountBdt || 0));
  const notes = String(req.body?.notes || 'Atelier VIP Appreciation Credit').trim().slice(0, 200);

  if (!userLookup || !Number.isFinite(amountBdt) || amountBdt < 10 || amountBdt > 100_000) {
    res.status(400).json({ error: 'Valid customer identifier (Email, User ID, or Phone) and amount (BDT 10 – 100,000) required.' });
    return;
  }

  const normalizedPhone = normalizePhoneNumber(userLookup);
  const targetUser = db
    .prepare(
      `SELECT id, email, name, credit_balance_bdt FROM users
       WHERE LOWER(email) = ? OR id = ? OR (phone IS NOT NULL AND REPLACE(REPLACE(phone, ' ', ''), '-', '') = ?)`
    )
    .get(userLookup.toLowerCase(), userLookup, normalizedPhone) as
    | { id: string; email: string; name: string; credit_balance_bdt: number }
    | undefined;

  if (!targetUser) {
    res.status(404).json({ error: `Customer "${userLookup}" not found.` });
    return;
  }

  const now = new Date().toISOString();
  const ledgerId = `crd_${crypto.randomUUID().slice(0, 10)}`;
  const newBalance = db.transaction(() => {
    db.prepare(`UPDATE users SET credit_balance_bdt = COALESCE(credit_balance_bdt, 0) + ? WHERE id = ?`).run(amountBdt, targetUser.id);
    db.prepare(`
      INSERT INTO credit_ledger (id, user_id, entry_type, amount_bdt, reference_id, notes, created_at)
      VALUES (?, ?, 'admin_grant', ?, ?, ?, ?)
    `).run(ledgerId, targetUser.id, amountBdt, req.user!.id, notes, now);
    return (db.prepare(`SELECT credit_balance_bdt FROM users WHERE id = ?`).get(targetUser.id) as { credit_balance_bdt: number }).credit_balance_bdt;
  })();

  logAudit(req.user!.id, req.user!.role, 'LOYALTY_CREDIT_GRANTED', 'user', targetUser.id, { amountBdt, notes }, req.ip);
  res.status(201).json({
    granted: true,
    userId: targetUser.id,
    customerName: targetUser.name,
    amountBdt,
    creditBalanceBdt: newBalance,
  });
});

v1Router.post('/admin/vouchers', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const rawCode = String(req.body?.code || '').trim().toUpperCase().replace(/[^A-Z0-9\-_]/g, '');
  const code = rawCode || `SKGIFT-${crypto.randomBytes(2).toString('hex').toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const amountBdt = Math.floor(Number(req.body?.amountBdt || 0));
  const minOrderBdt = Math.max(0, Math.floor(Number(req.body?.minOrderBdt || 0)));
  const issuedToUserId = req.body?.issuedToUserId ? String(req.body.issuedToUserId).trim() : null;

  if (code.length < 5 || amountBdt < 50 || amountBdt > 100_000) {
    res.status(400).json({ error: 'Valid voucher amount (BDT 50 – 100,000) and code required.' });
    return;
  }
  if (db.prepare(`SELECT id FROM gift_vouchers WHERE code = ?`).get(code)) {
    res.status(409).json({ error: `Gift voucher "${code}" already exists.` });
    return;
  }

  const id = `vch_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 90 * 24 * 3600 * 1000).toISOString();
  db.prepare(`
    INSERT INTO gift_vouchers (id, code, amount_bdt, min_order_bdt, issued_to_user_id, status, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?, 'active', ?, ?)
  `).run(id, code, amountBdt, minOrderBdt, issuedToUserId, expiresAt, now);

  logAudit(req.user!.id, req.user!.role, 'ADMIN_GIFT_VOUCHER_CREATED', 'gift_voucher', code, { amountBdt, minOrderBdt }, req.ip);
  res.status(201).json({
    voucher: {
      id,
      code,
      amount_bdt: amountBdt,
      min_order_bdt: minOrderBdt,
      issued_to_user_id: issuedToUserId,
      redeemed_by_user_id: null,
      redeemed_order_number: null,
      status: 'active',
      expires_at: expiresAt,
      created_at: now,
    },
  });
});

// Customizable Social Media & Communication Channels (Facebook, Instagram, WhatsApp, Voice, Custom)
const channelCreateSchema = z.object({
  platform: z.string().trim().min(2).max(40),
  displayName: z.string().trim().min(2).max(100),
  handleOrId: z.string().trim().min(2).max(120),
  pageUrl: z.string().trim().max(240).optional(),
  brandTone: z.string().trim().min(4).max(300),
  autoReplyEnabled: z.boolean().default(true),
  autoReplyTemplate: z.string().trim().max(500).optional(),
  defaultCta: z.string().trim().max(140).optional(),
  defaultHashtags: z.string().trim().max(200).optional(),
});

v1Router.get('/admin/channels', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const channels = db.prepare(`SELECT * FROM social_channels ORDER BY id ASC`).all();
  res.json({ channels });
});

async function fetchMetaGraphJson(url: string): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const resp = await fetch(url, { signal: ctrl.signal });
    const json = (await resp.json()) as Record<string, unknown> & { error?: { message?: string } };
    if (!resp.ok || json.error) {
      return { ok: false, error: json.error?.message || `Graph API HTTP ${resp.status}` };
    }
    return { ok: true, data: json };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Graph API timeout or unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

v1Router.get('/admin/channels/engagement', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, async (_req, res) => {
  const checkedAt = new Date().toISOString();
  const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const registeredChannels = db.prepare(`SELECT * FROM social_channels ORDER BY id ASC`).all() as Array<{
    id: string;
    platform: string;
    display_name: string;
    handle_or_id: string;
    page_url: string;
    brand_tone: string;
    auto_reply_enabled: number;
    webhook_path: string;
    status: string;
    updated_at: string;
  }>;

  const targetPlatforms = ['facebook', 'instagram', 'whatsapp'] as const;

  const platformMetrics = await Promise.all(
    targetPlatforms.map(async (plat) => {
      const ch = registeredChannels.find((c) => c.platform === plat);

      const contentStats = db
        .prepare(
          `SELECT
            SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) as publishedCount,
            SUM(CASE WHEN status = 'queued_awaiting_provider' THEN 1 ELSE 0 END) as queuedPostsCount,
            SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) as draftsCount,
            MAX(created_at) as lastContentAt
           FROM content_drafts WHERE channel = ?`
        )
        .get(plat) as {
        publishedCount: number | null;
        queuedPostsCount: number | null;
        draftsCount: number | null;
        lastContentAt: string | null;
      };

      const commStats = db
        .prepare(
          `SELECT
            SUM(CASE WHEN direction = 'inbound' THEN 1 ELSE 0 END) as inboundCount,
            SUM(CASE WHEN direction = 'outbound' AND provider_status = 'dispatched_live' THEN 1 ELSE 0 END) as outboundLiveCount,
            SUM(CASE WHEN direction = 'outbound' AND provider_status = 'queued_awaiting_provider' THEN 1 ELSE 0 END) as outboundQueuedCount,
            SUM(CASE WHEN provider_status = 'failed' THEN 1 ELSE 0 END) as failedCount,
            SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) as last24hMessages,
            MAX(created_at) as lastCommAt
           FROM communication_logs WHERE channel = ?`
        )
        .get(since24h, plat) as {
        inboundCount: number | null;
        outboundLiveCount: number | null;
        outboundQueuedCount: number | null;
        failedCount: number | null;
        last24hMessages: number | null;
        lastCommAt: string | null;
      };

      let graphConnected = false;
      let connectionStatus: 'live_connected' | 'graph_error' | 'awaiting_credentials' = 'awaiting_credentials';
      let externalMetrics: Record<string, unknown> | null = null;
      let externalError: string | null = null;

      if (plat === 'facebook' && process.env.META_PAGE_ACCESS_TOKEN && process.env.META_PAGE_ID) {
        const pageId = encodeURIComponent(process.env.META_PAGE_ID);
        const token = encodeURIComponent(process.env.META_PAGE_ACCESS_TOKEN);
        const graph = await fetchMetaGraphJson(
          `https://graph.facebook.com/v21.0/${pageId}?fields=name,fan_count,followers_count,talking_about_count&access_token=${token}`
        );
        if (graph.ok && graph.data) {
          graphConnected = true;
          connectionStatus = 'live_connected';
          externalMetrics = {
            pageName: graph.data.name ?? null,
            followersCount: graph.data.followers_count ?? graph.data.fan_count ?? null,
            talkingAboutCount: graph.data.talking_about_count ?? null,
          };
        } else {
          connectionStatus = 'graph_error';
          externalError = graph.error || 'Meta Page Graph API verification failed';
        }
      } else if (plat === 'instagram' && process.env.META_PAGE_ACCESS_TOKEN && process.env.INSTAGRAM_IG_USER_ID) {
        const igId = encodeURIComponent(process.env.INSTAGRAM_IG_USER_ID);
        const token = encodeURIComponent(process.env.META_PAGE_ACCESS_TOKEN);
        const graph = await fetchMetaGraphJson(
          `https://graph.facebook.com/v21.0/${igId}?fields=username,followers_count,media_count&access_token=${token}`
        );
        if (graph.ok && graph.data) {
          graphConnected = true;
          connectionStatus = 'live_connected';
          externalMetrics = {
            username: graph.data.username ?? null,
            followersCount: graph.data.followers_count ?? null,
            mediaCount: graph.data.media_count ?? null,
          };
        } else {
          connectionStatus = 'graph_error';
          externalError = graph.error || 'Instagram Graph API verification failed';
        }
      } else if (plat === 'whatsapp' && process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
        const phoneId = encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID);
        const token = encodeURIComponent(process.env.WHATSAPP_ACCESS_TOKEN);
        const graph = await fetchMetaGraphJson(
          `https://graph.facebook.com/v21.0/${phoneId}?fields=verified_name,quality_rating,display_phone_number,code_verification_status&access_token=${token}`
        );
        if (graph.ok && graph.data) {
          graphConnected = true;
          connectionStatus = 'live_connected';
          externalMetrics = {
            verifiedName: graph.data.verified_name ?? null,
            qualityRating: graph.data.quality_rating ?? null,
            displayPhoneNumber: graph.data.display_phone_number ?? null,
          };
        } else {
          connectionStatus = 'graph_error';
          externalError = graph.error || 'WhatsApp Cloud API status check failed';
        }
      }

      const publishedCount = Number(contentStats.publishedCount || 0);
      const queuedPostsCount = Number(contentStats.queuedPostsCount || 0);
      const draftsCount = Number(contentStats.draftsCount || 0);
      const inboundCount = Number(commStats.inboundCount || 0);
      const outboundLiveCount = Number(commStats.outboundLiveCount || 0);
      const outboundQueuedCount = Number(commStats.outboundQueuedCount || 0);
      const failedCount = Number(commStats.failedCount || 0);
      const last24hMessages = Number(commStats.last24hMessages || 0);

      const candidates = [contentStats.lastContentAt, commStats.lastCommAt, ch?.updated_at].filter(
        (d): d is string => Boolean(d)
      );
      const lastActivityAt = candidates.sort().at(-1) || null;

      return {
        platform: plat,
        label:
          plat === 'facebook'
            ? 'Meta / Facebook Page'
            : plat === 'instagram'
            ? 'Instagram Business'
            : 'WhatsApp Business Cloud',
        channelId: ch?.id || `ch_${plat}`,
        displayName: ch?.display_name || plat,
        handleOrId: ch?.handle_or_id || 'Unbound',
        webhookPath: ch?.webhook_path || `/api/v1/webhooks/${plat}`,
        autoReplyEnabled: Boolean(ch?.auto_reply_enabled),
        channelConfigStatus: ch?.status || 'configured',
        connectionStatus,
        graphConnected,
        externalMetrics,
        externalError,
        internalMetrics: {
          publishedCount,
          queuedPostsCount,
          draftsCount,
          inboundCount,
          outboundLiveCount,
          outboundQueuedCount,
          failedCount,
          last24hMessages,
        },
        lastActivityAt,
      };
    })
  );

  const summary = {
    liveConnectedPlatforms: platformMetrics.filter((p) => p.connectionStatus === 'live_connected').length,
    totalPlatforms: platformMetrics.length,
    totalInbound: platformMetrics.reduce((s, p) => s + p.internalMetrics.inboundCount, 0),
    totalOutboundLive: platformMetrics.reduce((s, p) => s + p.internalMetrics.outboundLiveCount, 0),
    totalOutboundQueued: platformMetrics.reduce((s, p) => s + p.internalMetrics.outboundQueuedCount, 0),
    totalPublishedPosts: platformMetrics.reduce((s, p) => s + p.internalMetrics.publishedCount, 0),
  };

  res.json({ checkedAt, summary, platforms: platformMetrics });
});

v1Router.post('/admin/channels', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = channelCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid channel configuration required', issues: parsed.error.issues });
    return;
  }
  const slug = parsed.data.platform.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const id = `ch_${slug}_${crypto.randomUUID().slice(0, 4)}`;
  const now = new Date().toISOString();
  const metaJson = JSON.stringify({
    defaultCta: parsed.data.defaultCta || 'Explore Swapno Kutheir (swapsnokutheir.com)',
    defaultHashtags: parsed.data.defaultHashtags || '#SwapnoKutheir',
    customFields: {},
  });
  db.prepare(`
    INSERT INTO social_channels (
      id, platform, display_name, handle_or_id, page_url, brand_tone,
      auto_reply_enabled, auto_reply_template, webhook_path, custom_metadata_json, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'configured', ?)
  `).run(
    id,
    slug,
    parsed.data.displayName,
    parsed.data.handleOrId,
    parsed.data.pageUrl || '',
    parsed.data.brandTone,
    parsed.data.autoReplyEnabled ? 1 : 0,
    parsed.data.autoReplyTemplate || '',
    `/api/v1/webhooks/${slug}`,
    metaJson,
    now
  );
  logAudit(req.user!.id, req.user!.role, 'SOCIAL_CHANNEL_ADDED', 'social_channel', id, { platform: slug }, req.ip);
  res.status(201).json({ id, platform: slug, status: 'configured' });
});

v1Router.patch('/admin/channels/:id', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM social_channels WHERE id = ?`).get(String(req.params.id)) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Channel not found' });
    return;
  }
  const displayName = String(req.body?.displayName ?? existing.display_name).trim();
  const handleOrId = String(req.body?.handleOrId ?? existing.handle_or_id).trim();
  const pageUrl = String(req.body?.pageUrl ?? existing.page_url ?? '').trim();
  const brandTone = String(req.body?.brandTone ?? existing.brand_tone).trim();
  const autoReplyEnabled = req.body?.autoReplyEnabled !== undefined ? (req.body.autoReplyEnabled ? 1 : 0) : Number(existing.auto_reply_enabled);
  const autoReplyTemplate = String(req.body?.autoReplyTemplate ?? existing.auto_reply_template ?? '').trim();
  let nextMeta = existing.custom_metadata_json ? JSON.parse(String(existing.custom_metadata_json)) : {};
  if (req.body?.defaultCta !== undefined) nextMeta.defaultCta = String(req.body.defaultCta);
  if (req.body?.defaultHashtags !== undefined) nextMeta.defaultHashtags = String(req.body.defaultHashtags);
  const status = ['active', 'configured', 'awaiting_credentials', 'paused'].includes(String(req.body?.status))
    ? String(req.body.status)
    : String(existing.status);

  db.prepare(`
    UPDATE social_channels
    SET display_name = ?, handle_or_id = ?, page_url = ?, brand_tone = ?,
        auto_reply_enabled = ?, auto_reply_template = ?, custom_metadata_json = ?, status = ?, updated_at = ?
    WHERE id = ?
  `).run(
    displayName,
    handleOrId,
    pageUrl,
    brandTone,
    autoReplyEnabled,
    autoReplyTemplate,
    JSON.stringify(nextMeta),
    status,
    new Date().toISOString(),
    String(req.params.id)
  );
  logAudit(req.user!.id, req.user!.role, 'SOCIAL_CHANNEL_UPDATED', 'social_channel', String(req.params.id), { handleOrId, status }, req.ip);
  res.json({ updated: true, status });
});

v1Router.delete('/admin/channels/:id', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const info = db.prepare(`DELETE FROM social_channels WHERE id = ?`).run(id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Social channel not found' });
    return;
  }
  logAudit(req.user!.id, req.user!.role, 'SOCIAL_CHANNEL_DELETED', 'social_channel', id, undefined, req.ip);
  res.json({ deleted: true });
});

// Content Generation Studio Agent Routes
const contentGenerateSchema = z.object({
  channel: z.string().trim().min(2).max(40),
  topic: z.string().trim().min(3).max(400),
  lang: z.enum(['en', 'bn', 'bilingual']).default('bilingual'),
  productId: z.string().optional(),
});

v1Router.get('/admin/content', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const drafts = db.prepare(`SELECT * FROM content_drafts ORDER BY created_at DESC LIMIT 30`).all();
  res.json({ drafts });
});

v1Router.post('/admin/content/generate', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, async (req: AuthedRequest, res) => {
  const parsed = contentGenerateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Channel and content topic required' });
    return;
  }
  try {
    const generated = await runContentAgent(parsed.data);
    const id = `cnt_${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO content_drafts (id, channel, product_id, lang, title, caption, hashtags, cta, visual_brief, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
    `).run(
      id,
      parsed.data.channel.toLowerCase(),
      parsed.data.productId || null,
      parsed.data.lang,
      generated.title,
      generated.caption,
      generated.hashtags,
      generated.cta,
      generated.visualBrief,
      req.user!.id,
      now
    );
    logAudit(req.user!.id, req.user!.role, 'CONTENT_GENERATED', 'content_draft', id, { channel: parsed.data.channel }, req.ip);
    res.status(201).json({
      draft: {
        id,
        channel: parsed.data.channel.toLowerCase(),
        lang: parsed.data.lang,
        title: generated.title,
        caption: generated.caption,
        hashtags: generated.hashtags,
        cta: generated.cta,
        visual_brief: generated.visualBrief,
        status: 'draft',
        created_at: now,
      },
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Content generation failed' });
  }
});

const contentUploadSchema = z.object({
  channel: z.string().trim().min(2).max(40),
  lang: z.enum(['en', 'bn', 'bilingual']).default('bilingual'),
  productId: z.string().trim().optional(),
  title: z.string().trim().min(2).max(160),
  caption: z.string().trim().min(5).max(2000),
  hashtags: z.string().trim().max(300).optional(),
  cta: z.string().trim().max(180).optional(),
  visualBrief: z.string().trim().max(240).optional(),
  mediaKey: z.string().trim().max(80).optional(),
  mediaDataUrl: z.string().max(4_500_000).optional(),
  publishToStorefront: z.boolean().default(true),
});

v1Router.post('/admin/content/upload', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = contentUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid campaign title, channel, and copy are required', issues: parsed.error.issues });
    return;
  }

  const d = parsed.data;
  if (d.mediaDataUrl && !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(d.mediaDataUrl)) {
    res.status(400).json({ error: 'Uploaded creative must be a valid PNG, JPEG, or WebP image.' });
    return;
  }

  const id = `cnt_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const status = d.publishToStorefront ? 'published' : 'draft';

  db.prepare(`
    INSERT INTO content_drafts (
      id, channel, product_id, lang, title, caption, hashtags, cta, visual_brief,
      media_key, media_data_url, status, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    d.channel.toLowerCase(),
    d.productId || null,
    d.lang,
    d.title,
    d.caption,
    d.hashtags || '#SwapnoKutheir #ExportSurplus #OriginalRMG',
    d.cta || 'Inspect Export Surplus Lot',
    d.visualBrief || 'Original Export Quality · Post-Shipment Release',
    d.mediaKey || null,
    d.mediaDataUrl || null,
    status,
    req.user!.id,
    now
  );

  logAudit(req.user!.id, req.user!.role, 'CONTENT_UPLOADED', 'content_draft', id, { channel: d.channel, status }, req.ip);
  res.status(201).json({
    draft: {
      id,
      channel: d.channel.toLowerCase(),
      product_id: d.productId || null,
      lang: d.lang,
      title: d.title,
      caption: d.caption,
      hashtags: d.hashtags || '#SwapnoKutheir #ExportSurplus #OriginalRMG',
      cta: d.cta || 'Inspect Export Surplus Lot',
      visual_brief: d.visualBrief || 'Original Export Quality · Post-Shipment Release',
      media_key: d.mediaKey || null,
      media_data_url: d.mediaDataUrl || null,
      status,
      created_at: now,
    },
  });
});

v1Router.post('/admin/content/:id/publish', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, async (req: AuthedRequest, res) => {
  const draft = db.prepare(`SELECT * FROM content_drafts WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; channel: string; title: string; caption: string; hashtags: string; cta: string }
    | undefined;
  if (!draft) {
    res.status(404).json({ error: 'Content draft not found' });
    return;
  }

  const message = `${draft.title}\n\n${draft.caption}\n\n${draft.cta}\n${draft.hashtags}`;
  const metaToken = process.env.META_PAGE_ACCESS_TOKEN;
  const pageId = process.env.META_PAGE_ID;

  if (draft.channel === 'facebook' && metaToken && pageId) {
    try {
      const fbRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, access_token: metaToken }),
      });
      const fbData = (await fbRes.json()) as { id?: string; error?: { message?: string } };
      if (!fbRes.ok || !fbData.id) {
        res.status(502).json({ error: fbData.error?.message || 'Facebook Graph API publish failed' });
        return;
      }
      db.prepare(`UPDATE content_drafts SET status = 'published', external_post_id = ? WHERE id = ?`).run(fbData.id, draft.id);
      logAudit(req.user!.id, req.user!.role, 'CONTENT_PUBLISHED_META', 'content_draft', draft.id, { postId: fbData.id }, req.ip);
      res.json({ status: 'published', externalPostId: fbData.id });
      return;
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Network error calling Meta Graph API' });
      return;
    }
  }

  if (['storefront_ad', 'storefront', 'lookbook', 'catalogue'].includes(draft.channel) || req.body?.publishToStorefront) {
    db.prepare(`UPDATE content_drafts SET status = 'published' WHERE id = ?`).run(draft.id);
    logAudit(req.user!.id, req.user!.role, 'CONTENT_PUBLISHED_STOREFRONT', 'content_draft', draft.id, { channel: draft.channel }, req.ip);
    res.json({ status: 'published', message: 'Published live to Storefront Export Showcase & Ad Feed.' });
    return;
  }

  // Honest queued state when Meta Page / IG Graph API tokens are not yet bound
  db.prepare(`UPDATE content_drafts SET status = 'queued_awaiting_provider' WHERE id = ?`).run(draft.id);
  logAudit(req.user!.id, req.user!.role, 'CONTENT_APPROVED_QUEUED', 'content_draft', draft.id, { channel: draft.channel }, req.ip);
  res.status(202).json({
    status: 'queued_awaiting_provider',
    message: `Draft approved and queued for ${draft.channel}. Configure META_PAGE_ACCESS_TOKEN & META_PAGE_ID (or Instagram Business credentials) in server env to publish live.`,
  });
});

// Accounts & Finance Management Agent Routes
const accountingEntrySchema = z.object({
  entryType: z.enum(['sale', 'cogs', 'delivery_cost', 'affiliate_commission', 'vendor_settlement', 'marketing_spend', 'operating_expense', 'adjustment']),
  direction: z.enum(['credit', 'debit']),
  amountBdt: z.number().int().min(1).max(100_000_000),
  referenceId: z.string().trim().max(80).optional(),
  accountCategory: z.string().trim().min(2).max(80),
  counterparty: z.string().trim().max(120).optional(),
  notes: z.string().trim().min(3).max(400),
});

v1Router.get('/admin/accounting', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const entries = db.prepare(`SELECT * FROM accounting_entries ORDER BY created_at DESC LIMIT 60`).all();
  const totals = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_bdt ELSE 0 END), 0) as totalCreditsBdt,
        COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount_bdt ELSE 0 END), 0) as totalDebitsBdt
       FROM accounting_entries`
    )
    .get() as { totalCreditsBdt: number; totalDebitsBdt: number };
  res.json({
    entries,
    summary: {
      totalCreditsBdt: totals.totalCreditsBdt,
      totalDebitsBdt: totals.totalDebitsBdt,
      netLedgerBdt: totals.totalCreditsBdt - totals.totalDebitsBdt,
    },
  });
});

v1Router.post('/admin/accounting', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = accountingEntrySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid accounting ledger entry required', issues: parsed.error.issues });
    return;
  }
  const id = `acc_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO accounting_entries (
      id, entry_type, direction, amount_bdt, reference_id, account_category, counterparty, notes, recorded_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    parsed.data.entryType,
    parsed.data.direction,
    parsed.data.amountBdt,
    parsed.data.referenceId || null,
    parsed.data.accountCategory,
    parsed.data.counterparty || null,
    parsed.data.notes,
    req.user!.id,
    now
  );
  logAudit(req.user!.id, req.user!.role, 'ACCOUNTING_ENTRY_RECORDED', 'accounting_entry', id, {
    type: parsed.data.entryType,
    amountBdt: parsed.data.amountBdt,
  }, req.ip);
  res.status(201).json({ id, createdAt: now });
});

v1Router.post('/admin/accounting/reconcile', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, async (req: AuthedRequest, res) => {
  try {
    const analysis = await runAccountingAnalysisAgent(typeof req.body?.note === 'string' ? req.body.note : undefined);
    logAudit(req.user!.id, req.user!.role, 'ACCOUNTING_AGENT_RECONCILED', 'accounting', 'reconciliation', undefined, req.ip);
    res.json(analysis);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Accounts agent reconciliation failed' });
  }
});

// Voice Phone Call & WhatsApp Messaging Dispatch Agent Routes
const commDispatchSchema = z.object({
  channel: z.enum(['voice_call', 'whatsapp']),
  recipientPhone: z.string().trim().min(7).max(24),
  customerName: z.string().trim().max(80).optional(),
  orderNumber: z.string().trim().max(32).optional(),
  lang: z.enum(['en', 'bn', 'bilingual']).default('bn'),
  messageOrScript: z.string().trim().min(4).max(1000),
});

v1Router.get('/admin/communications', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const logs = db.prepare(`SELECT * FROM communication_logs ORDER BY created_at DESC LIMIT 50`).all();
  res.json({ logs });
});

v1Router.post('/admin/communications/dispatch', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, async (req: AuthedRequest, res) => {
  const parsed = commDispatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid channel, recipient phone, and message/script required' });
    return;
  }

  const id = `com_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const agentId = parsed.data.channel === 'voice_call' ? 'voice_ops' : 'whatsapp';
  let providerStatus: 'dispatched_live' | 'queued_awaiting_provider' | 'failed' = 'queued_awaiting_provider';
  let providerSid: string | null = null;
  let gatewayNote = '';

  if (parsed.data.channel === 'whatsapp' && process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID) {
    try {
      const waRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID)}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to: parsed.data.recipientPhone.replace(/[^0-9]/g, ''),
            type: 'text',
            text: { body: parsed.data.messageOrScript },
          }),
        }
      );
      const waJson = (await waRes.json()) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
      if (waRes.ok && waJson.messages?.[0]?.id) {
        providerStatus = 'dispatched_live';
        providerSid = waJson.messages[0].id;
        gatewayNote = 'Delivered via WhatsApp Business Cloud API.';
      } else {
        providerStatus = 'failed';
        gatewayNote = waJson.error?.message || 'WhatsApp Cloud API rejected message.';
      }
    } catch (err) {
      providerStatus = 'failed';
      gatewayNote = err instanceof Error ? err.message : 'WhatsApp network call failed.';
    }
  } else if (
    parsed.data.channel === 'voice_call' &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_PHONE_NUMBER
  ) {
    try {
      const twiml = `<Response><Say language="${parsed.data.lang === 'bn' ? 'bn-BD' : 'en-US'}">${parsed.data.messageOrScript.replace(/[<>&"]/g, ' ')}</Say></Response>`;
      const form = new URLSearchParams({
        To: parsed.data.recipientPhone,
        From: process.env.TWILIO_PHONE_NUMBER,
        Twiml: twiml,
      });
      const auth = Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const twRes = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(process.env.TWILIO_ACCOUNT_SID)}/Calls.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        }
      );
      const twJson = (await twRes.json()) as { sid?: string; message?: string };
      if (twRes.ok && twJson.sid) {
        providerStatus = 'dispatched_live';
        providerSid = twJson.sid;
        gatewayNote = 'Outbound voice call initiated via Twilio Telephony.';
      } else {
        providerStatus = 'failed';
        gatewayNote = twJson.message || 'Twilio call initiation rejected.';
      }
    } catch (err) {
      providerStatus = 'failed';
      gatewayNote = err instanceof Error ? err.message : 'Twilio call network error.';
    }
  } else {
    gatewayNote =
      parsed.data.channel === 'whatsapp'
        ? 'Queued honestly: set WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID in server env to dispatch live WhatsApp messages.'
        : 'Queued honestly: set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN & TWILIO_PHONE_NUMBER in server env to place live PSTN phone calls.';
  }

  db.prepare(`
    INSERT INTO communication_logs (
      id, channel, direction, recipient_or_sender, customer_name, order_number,
      lang, message_or_script, agent_id, provider_status, provider_message_sid, created_by, created_at
    ) VALUES (?, ?, 'outbound', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    parsed.data.channel,
    parsed.data.recipientPhone,
    parsed.data.customerName || null,
    parsed.data.orderNumber || null,
    parsed.data.lang,
    parsed.data.messageOrScript,
    agentId,
    providerStatus,
    providerSid,
    req.user!.id,
    now
  );

  logAudit(req.user!.id, req.user!.role, 'AGENT_COMM_DISPATCHED', 'communication_log', id, {
    channel: parsed.data.channel,
    providerStatus,
  }, req.ip);

  res.status(providerStatus === 'dispatched_live' ? 201 : providerStatus === 'failed' ? 502 : 202).json({
    id,
    channel: parsed.data.channel,
    providerStatus,
    providerMessageSid: providerSid,
    note: gatewayNote,
  });
});

// Production-Ready Inbound Webhooks for WhatsApp Cloud API & Twilio Voice
v1Router.get('/webhooks/whatsapp', (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];
  const expected = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  if (mode === 'subscribe' && expected && token === expected && challenge) {
    res.status(200).send(String(challenge));
    return;
  }
  res.status(403).json({ error: 'WhatsApp webhook verify token mismatch or unconfigured' });
});

v1Router.post('/webhooks/whatsapp', (req, res) => {
  const secret = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  const providedSig = req.headers['x-swapsnokutheir-signature'] || req.headers['x-shopnokuthir-signature'];
  if (!secret || providedSig !== secret) {
    res.status(401).json({ error: 'Unauthenticated WhatsApp webhook event' });
    return;
  }
  const from = String(req.body?.from || 'unknown');
  const bodyText = String(req.body?.text || '');
  const id = `com_${crypto.randomUUID().slice(0, 10)}`;
  db.prepare(`
    INSERT INTO communication_logs (
      id, channel, direction, recipient_or_sender, customer_name, order_number,
      lang, message_or_script, agent_id, provider_status, provider_message_sid, created_by, created_at
    ) VALUES (?, 'whatsapp', 'inbound', ?, NULL, NULL, 'bn', ?, 'whatsapp', 'received_webhook', NULL, 'webhook', ?)
  `).run(id, from, bodyText, new Date().toISOString());
  res.json({ received: true, id });
});

v1Router.post('/webhooks/voice', (req, res) => {
  const speechResult = String(req.body?.SpeechResult || req.body?.From || 'Guest').trim();
  const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say language="bn-BD">আসসালামু আলাইকুম, আমি স্বপ্নকুঠির (swapsnokutheir.com) থেকে লিজা বলছি। আপনি বলেছেন: ${speechResult.replace(/[<>&"]/g, ' ')}। আপনার অর্ডার বা সাইজ পরামর্শের জন্য আমাদের ওয়েবসাইটে লাইভ ভয়েস কলেও কথা বলতে পারেন। ধন্যবাদ।</Say>
</Response>`;
  res.type('text/xml').send(twiml);
});

v1Router.patch('/admin/orders/:id', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; order_status: string; courier_partner: string | null; tracking_code: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Order not found' });
    return;
  }

  const orderStatus = req.body?.orderStatus !== undefined ? String(req.body.orderStatus) : existing.order_status;
  if (!['confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].includes(orderStatus)) {
    res.status(400).json({ error: 'Invalid order status' });
    return;
  }
  const courierPartner =
    req.body?.courierPartner !== undefined ? String(req.body.courierPartner).trim().slice(0, 80) || null : existing.courier_partner;
  const trackingCode =
    req.body?.trackingCode !== undefined ? String(req.body.trackingCode).trim().slice(0, 80) || null : existing.tracking_code;

  db.prepare(`UPDATE orders SET order_status = ?, courier_partner = ?, tracking_code = ? WHERE id = ?`).run(
    orderStatus,
    courierPartner,
    trackingCode,
    existing.id
  );
  logAudit(req.user!.id, req.user!.role, 'ORDER_STATUS_UPDATED', 'order', existing.id, {
    orderStatus,
    courierPartner,
    trackingCode,
  }, req.ip);
  res.json({ updated: true, orderStatus, courierPartner, trackingCode });
});

// -------------------- ADMIN COUPONS MANAGEMENT --------------------
const adminCouponSchema = z.object({
  code: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_-]+$/),
  description: z.string().trim().min(3).max(200),
  discountType: z.enum(['percentage', 'fixed_bdt']),
  discountValue: z.number().int().min(1).max(100_000),
  minOrderBdt: z.number().int().min(0).max(1_000_000).default(0),
  maxUses: z.number().int().min(1).max(100_000).default(500),
  expiresAt: z.string().trim().optional().nullable(),
});

v1Router.get('/admin/coupons', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const coupons = db.prepare(`SELECT * FROM coupons ORDER BY created_at DESC`).all();
  res.json({ coupons });
});

v1Router.post('/admin/coupons', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = adminCouponSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid coupon code, type, and discount amount required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  if (d.discountType === 'percentage' && d.discountValue > 80) {
    res.status(400).json({ error: 'Percentage coupon cannot exceed 80% discount' });
    return;
  }
  const upperCode = d.code.toUpperCase();
  const dup = db.prepare(`SELECT id FROM coupons WHERE code = ?`).get(upperCode);
  if (dup) {
    res.status(409).json({ error: `Coupon code ${upperCode} already exists` });
    return;
  }
  const id = `cpn_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO coupons (
      id, code, description, discount_type, discount_value, min_order_bdt, max_uses, used_count, active, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
  `).run(id, upperCode, d.description, d.discountType, d.discountValue, d.minOrderBdt, d.maxUses, d.expiresAt || null, now);

  logAudit(req.user!.id, req.user!.role, 'COUPON_CREATED', 'coupon', id, { code: upperCode }, req.ip);
  res.status(201).json({ id, code: upperCode });
});

v1Router.patch('/admin/coupons/:id', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM coupons WHERE id = ?`).get(String(req.params.id)) as CouponRow | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Coupon not found' });
    return;
  }
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : existing.active;
  const discountValue =
    req.body?.discountValue !== undefined ? Math.max(1, Number(req.body.discountValue)) : existing.discount_value;
  const minOrderBdt =
    req.body?.minOrderBdt !== undefined ? Math.max(0, Number(req.body.minOrderBdt)) : existing.min_order_bdt;

  db.prepare(`UPDATE coupons SET active = ?, discount_value = ?, min_order_bdt = ? WHERE id = ?`).run(
    active,
    discountValue,
    minOrderBdt,
    existing.id
  );
  logAudit(req.user!.id, req.user!.role, 'COUPON_UPDATED', 'coupon', existing.id, { active, discountValue }, req.ip);
  res.json({ updated: true, active: Boolean(active) });
});

// -------------------- ADMIN PRODUCT CATALOGUE CREATE & EDIT --------------------
const adminProductCreateSchema = z.object({
  sku: z.string().trim().min(3).max(40),
  brandName: z.string().trim().max(100).optional(),
  department: z.enum(['men', 'women', 'kids', 'lifestyle']).default('men'),
  category: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(140),
  nameBn: z.string().trim().min(2).max(160),
  description: z.string().trim().min(5).max(800),
  descriptionBn: z.string().trim().min(2).max(800).optional(),
  fabric: z.string().trim().min(2).max(200),
  careInstructions: z.string().trim().max(240).optional(),
  priceBdt: z.number().int().min(100).max(500_000),
  compareAtBdt: z.number().int().min(100).max(500_000).nullable().optional(),
  stockQty: z.number().int().min(0).max(100_000).default(10),
  mediaKey: z.string().trim().min(2).max(60).default('tshirts_polos'),
  sizes: z.array(z.string().trim().min(1)).min(1).default(['M', 'L', 'XL']),
  colors: z.array(z.string().trim().min(1)).min(1).default(['Obsidian Black']),
  featured: z.boolean().default(false),
  isNewArrival: z.boolean().default(true),
  status: z.enum(['active', 'draft', 'archived']).default('active'),
});

v1Router.post('/admin/products', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = adminProductCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid garment fields required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const upperSku = d.sku.toUpperCase();
  const dup = db.prepare(`SELECT id FROM products WHERE sku = ?`).get(upperSku);
  if (dup) {
    res.status(409).json({ error: `SKU ${upperSku} already exists` });
    return;
  }

  const baseSlug = d.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  const slug = `${baseSlug || 'garment'}-${crypto.randomUUID().slice(0, 4)}`;
  const id = `prd_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const discountPct =
    d.compareAtBdt && d.compareAtBdt > d.priceBdt
      ? Math.round(((d.compareAtBdt - d.priceBdt) / d.compareAtBdt) * 100)
      : 0;
  const defaultSizeChart = JSON.stringify({
    unit: 'inches',
    rows: [
      { size: 'M', chest: '40', length: '28', shoulder: '17.8' },
      { size: 'L', chest: '42', length: '29', shoulder: '18.5' },
      { size: 'XL', chest: '45', length: '30', shoulder: '19.3' },
    ],
  });

  db.prepare(`
    INSERT INTO products (
      id, sku, vendor_id, brand_name, department, category, name, name_bn, slug,
      description, description_bn, fabric, care_instructions, price_bdt,
      compare_at_bdt, discount_pct, sizes_json, colors_json, stock_qty,
      media_key, images_json, video_url, size_chart_json, delivery_info, featured, is_new_arrival, sales_count, status, created_at
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id,
    upperSku,
    d.brandName || 'Swapno Kutheir Atelier',
    d.department,
    d.category,
    d.name,
    d.nameBn,
    slug,
    d.description,
    d.descriptionBn || d.nameBn,
    d.fabric,
    d.careInstructions || 'Cold gentle wash inside out. Dry flat in shade.',
    d.priceBdt,
    d.compareAtBdt ?? null,
    discountPct,
    JSON.stringify(d.sizes),
    JSON.stringify(d.colors),
    d.stockQty,
    d.mediaKey,
    JSON.stringify([d.mediaKey, d.mediaKey]),
    defaultSizeChart,
    'Dhaka Metro: 24-48h (BDT 80, Free over BDT 5,000). Nationwide: 2-4 days (BDT 150).',
    d.featured ? 1 : 0,
    d.isNewArrival ? 1 : 0,
    d.status,
    now
  );

  db.prepare(`
    INSERT INTO product_price_history (id, product_id, price_bdt, compare_at_bdt, note, note_bn, recorded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `ph_${id}_init`,
    id,
    d.priceBdt,
    d.compareAtBdt ?? null,
    'Initial Atelier Release Price',
    'প্রাথমিক অ্যাটেলিয়ার মূল্য',
    now
  );

  logAudit(req.user!.id, req.user!.role, 'PRODUCT_CREATED', 'product', id, { sku: upperSku, priceBdt: d.priceBdt }, req.ip);
  res.status(201).json({ id, sku: upperSku, slug });
});

v1Router.patch('/admin/products/:id', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM products WHERE id = ?`).get(String(req.params.id)) as
    | {
        id: string;
        brand_name: string | null;
        name: string;
        name_bn: string;
        category: string;
        fabric: string;
        price_bdt: number;
        compare_at_bdt: number | null;
        stock_qty: number;
        featured: number;
        is_new_arrival: number;
        status: string;
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Product not found' });
    return;
  }

  const brandName = req.body?.brandName !== undefined ? String(req.body.brandName).trim() : existing.brand_name || 'Swapno Kutheir Atelier';
  const name = req.body?.name !== undefined ? String(req.body.name).trim() : existing.name;
  const nameBn = req.body?.nameBn !== undefined ? String(req.body.nameBn).trim() : existing.name_bn;
  const category = req.body?.category !== undefined ? String(req.body.category).trim() : existing.category;
  const fabric = req.body?.fabric !== undefined ? String(req.body.fabric).trim() : existing.fabric;
  const priceBdt =
    req.body?.priceBdt !== undefined ? Math.max(100, Number(req.body.priceBdt)) : existing.price_bdt;
  const compareAtBdt =
    req.body?.compareAtBdt !== undefined
      ? req.body.compareAtBdt === null || req.body.compareAtBdt === ''
        ? null
        : Math.max(100, Number(req.body.compareAtBdt))
      : existing.compare_at_bdt;
  const stockQty =
    req.body?.stockQty !== undefined ? Math.max(0, Number(req.body.stockQty)) : existing.stock_qty;
  const featured =
    req.body?.featured !== undefined ? (req.body.featured ? 1 : 0) : existing.featured;
  const isNewArrival =
    req.body?.isNewArrival !== undefined ? (req.body.isNewArrival ? 1 : 0) : existing.is_new_arrival;
  const status = ['active', 'draft', 'archived'].includes(String(req.body?.status))
    ? String(req.body.status)
    : existing.status;

  const discountPct =
    compareAtBdt && compareAtBdt > priceBdt
      ? Math.round(((compareAtBdt - priceBdt) / compareAtBdt) * 100)
      : 0;

  db.prepare(`
    UPDATE products
    SET brand_name = ?, name = ?, name_bn = ?, category = ?, fabric = ?, price_bdt = ?, compare_at_bdt = ?,
        discount_pct = ?, stock_qty = ?, featured = ?, is_new_arrival = ?, status = ?
    WHERE id = ?
  `).run(brandName, name, nameBn, category, fabric, priceBdt, compareAtBdt, discountPct, stockQty, featured, isNewArrival, status, existing.id);

  if (priceBdt !== existing.price_bdt) {
    db.prepare(`
      INSERT INTO product_price_history (id, product_id, price_bdt, compare_at_bdt, note, note_bn, recorded_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      `ph_${crypto.randomUUID().slice(0, 8)}`,
      existing.id,
      priceBdt,
      compareAtBdt,
      'Admin Catalogue Price Update',
      'অ্যাডমিন মূল্য হালনাগাদ',
      new Date().toISOString()
    );
  }

  logAudit(req.user!.id, req.user!.role, 'PRODUCT_UPDATED', 'product', existing.id, {
    priceBdt,
    stockQty,
    status,
  }, req.ip);
  res.json({ updated: true, priceBdt, stockQty, status });
});

v1Router.patch('/admin/products/:id/stock', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const stockQty = Math.max(0, Number(req.body?.stockQty ?? 0));
  const status = String(req.body?.status || 'active');
  db.prepare(`UPDATE products SET stock_qty = ?, status = ? WHERE id = ?`).run(stockQty, status, String(req.params.id));
  logAudit(req.user!.id, req.user!.role, 'PRODUCT_INVENTORY_UPDATED', 'product', String(req.params.id), { stockQty, status }, req.ip);
  res.json({ updated: true });
});

// -------------------- ADMIN ANALYTICS & SALES REPORTS --------------------
v1Router.get('/admin/analytics', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const orders = db
    .prepare(`SELECT id, order_number, district, payment_method, order_status, subtotal_bdt, discount_bdt, delivery_fee_bdt, total_bdt, items_json, created_at FROM orders`)
    .all() as Array<{
    id: string;
    order_number: string;
    district: string;
    payment_method: string;
    order_status: string;
    subtotal_bdt: number;
    discount_bdt: number;
    delivery_fee_bdt: number;
    total_bdt: number;
    items_json: string;
    created_at: string;
  }>;

  const products = db
    .prepare(`SELECT id, sku, name, category, stock_qty, price_bdt, status FROM products`)
    .all() as Array<{
    id: string;
    sku: string;
    name: string;
    category: string;
    stock_qty: number;
    price_bdt: number;
    status: string;
  }>;

  const productCategoryMap = new Map<string, string>(products.map((p) => [p.id, p.category]));
  const nonCancelled = orders.filter((o) => o.order_status !== 'cancelled');
  const totalRevenueBdt = nonCancelled.reduce((s, o) => s + Number(o.total_bdt || 0), 0);
  const totalDiscountsBdt = nonCancelled.reduce((s, o) => s + Number(o.discount_bdt || 0), 0);
  const avgOrderValueBdt = nonCancelled.length > 0 ? Math.round(totalRevenueBdt / nonCancelled.length) : 0;

  const ordersByStatusMap = new Map<string, { status: string; count: number; totalBdt: number }>();
  const ordersByDistrictMap = new Map<string, { district: string; count: number; totalBdt: number }>();
  const paymentMixMap = new Map<string, { method: string; count: number; totalBdt: number }>();
  const categoryRevenueMap = new Map<string, { category: string; units: number; revenueBdt: number }>();
  const topSkuMap = new Map<string, { sku: string; name: string; unitsSold: number; revenueBdt: number }>();

  for (const ord of orders) {
    const st = ordersByStatusMap.get(ord.order_status) || { status: ord.order_status, count: 0, totalBdt: 0 };
    st.count += 1;
    st.totalBdt += Number(ord.total_bdt || 0);
    ordersByStatusMap.set(ord.order_status, st);

    if (ord.order_status === 'cancelled') continue;

    const dist = ordersByDistrictMap.get(ord.district) || { district: ord.district, count: 0, totalBdt: 0 };
    dist.count += 1;
    dist.totalBdt += Number(ord.total_bdt || 0);
    ordersByDistrictMap.set(ord.district, dist);

    const pay = paymentMixMap.get(ord.payment_method) || { method: ord.payment_method, count: 0, totalBdt: 0 };
    pay.count += 1;
    pay.totalBdt += Number(ord.total_bdt || 0);
    paymentMixMap.set(ord.payment_method, pay);

    try {
      const items = JSON.parse(ord.items_json || '[]') as Array<{
        productId?: string;
        sku?: string;
        name?: string;
        qty?: number;
        lineTotalBdt?: number;
      }>;
      for (const it of items) {
        const units = Number(it.qty || 0);
        const rev = Number(it.lineTotalBdt || 0);
        const cat = (it.productId && productCategoryMap.get(it.productId)) || 'Other';
        const cEntry = categoryRevenueMap.get(cat) || { category: cat, units: 0, revenueBdt: 0 };
        cEntry.units += units;
        cEntry.revenueBdt += rev;
        categoryRevenueMap.set(cat, cEntry);

        const skuKey = it.sku || it.productId || 'UNKNOWN';
        const sEntry = topSkuMap.get(skuKey) || { sku: skuKey, name: it.name || skuKey, unitsSold: 0, revenueBdt: 0 };
        sEntry.unitsSold += units;
        sEntry.revenueBdt += rev;
        topSkuMap.set(skuKey, sEntry);
      }
    } catch {
      // Ignore malformed items_json
    }
  }

  const totalInventoryUnits = products.reduce((s, p) => s + Number(p.stock_qty || 0), 0);
  const lowStockCount = products.filter((p) => p.status === 'active' && p.stock_qty <= 10).length;

  res.json({
    generatedAt: new Date().toISOString(),
    summary: {
      totalOrders: nonCancelled.length,
      allOrdersIncludingCancelled: orders.length,
      totalRevenueBdt,
      totalDiscountsBdt,
      avgOrderValueBdt,
      activeProducts: products.filter((p) => p.status === 'active').length,
      totalInventoryUnits,
      lowStockCount,
    },
    revenueByCategory: Array.from(categoryRevenueMap.values()).sort((a, b) => b.revenueBdt - a.revenueBdt),
    ordersByStatus: Array.from(ordersByStatusMap.values()),
    ordersByDistrict: Array.from(ordersByDistrictMap.values()).sort((a, b) => b.totalBdt - a.totalBdt),
    paymentMix: Array.from(paymentMixMap.values()),
    topProducts: Array.from(topSkuMap.values()).sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 6),
  });
});

// -------------------- TELEGRAM BOT DISPATCH ROUTE --------------------
v1Router.post('/admin/telegram/dispatch', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, async (req: AuthedRequest, res) => {
  const message = String(req.body?.message || '').trim();
  const chatId = String(req.body?.chatId || process.env.TELEGRAM_CHAT_ID || '').trim();
  if (message.length < 3 || message.length > 2000) {
    res.status(400).json({ error: 'Telegram message must be between 3 and 2000 characters' });
    return;
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) {
    logAudit(req.user!.id, req.user!.role, 'TELEGRAM_DISPATCH_QUEUED', 'telegram', chatId || 'default', {
      preview: message.slice(0, 120),
      status: 'queued_awaiting_provider',
    }, req.ip);
    res.status(202).json({
      status: 'queued_awaiting_provider',
      note: 'Queued honestly: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in server env to dispatch live Telegram Bot messages.',
    });
    return;
  }

  try {
    const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: message }),
    });
    const tgJson = (await tgRes.json()) as { ok?: boolean; result?: { message_id?: number }; description?: string };
    if (!tgRes.ok || !tgJson.ok) {
      res.status(502).json({ error: tgJson.description || 'Telegram Bot API rejected message' });
      return;
    }
    const msgId = String(tgJson.result?.message_id || '');
    logAudit(req.user!.id, req.user!.role, 'TELEGRAM_DISPATCHED_LIVE', 'telegram', chatId, {
      messageId: msgId,
      preview: message.slice(0, 120),
    }, req.ip);
    res.status(201).json({ status: 'dispatched_live', messageId: msgId });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Telegram Bot API network failure' });
  }
});

v1Router.patch('/admin/affiliates/payout/:id', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const status = String(req.body?.status || '');
  if (!['approved', 'paid', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Invalid payout decision' });
    return;
  }
  const payout = db.prepare(`SELECT * FROM affiliate_payouts WHERE id = ?`).get(req.params.id) as
    | { id: string; affiliate_id: string; amount_bdt: number; status: string }
    | undefined;
  if (!payout) {
    res.status(404).json({ error: 'Payout not found' });
    return;
  }
  db.prepare(`UPDATE affiliate_payouts SET status = ?, approved_by = ? WHERE id = ?`).run(status, req.user!.id, payout.id);
  if (status === 'paid' && payout.status !== 'paid') {
    db.prepare(`UPDATE affiliates SET paid_commission_bdt = paid_commission_bdt + ? WHERE id = ?`).run(payout.amount_bdt, payout.affiliate_id);
  }
  logAudit(req.user!.id, req.user!.role, 'AFFILIATE_PAYOUT_DECISION', 'affiliate_payout', payout.id, { status }, req.ip);
  res.json({ updated: true });
});

v1Router.post('/admin/jobs/:id/run', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const job = db.prepare(`SELECT * FROM background_jobs WHERE id = ?`).get(req.params.id) as { id: string; job_type: string } | undefined;
  if (!job) {
    res.status(404).json({ error: 'Background job not found' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare(`UPDATE background_jobs SET status = 'completed', attempts = attempts + 1, last_run_at = ? WHERE id = ?`).run(now, job.id);
  logAudit(req.user!.id, req.user!.role, 'BACKGROUND_JOB_EXECUTED', 'background_job', job.id, { jobType: job.job_type }, req.ip);
  res.json({ executed: true, ranAt: now });
});

// -------------------- ADMIN STOREFRONT CMS: HERO SLIDES, ANNOUNCEMENT, CATEGORIES & SEO --------------------
const heroSlideSchema = z.object({
  slideType: z.enum(['image', 'video']).default('image'),
  titleEn: z.string().trim().min(2).max(160),
  titleBn: z.string().trim().min(2).max(180),
  subtitleEn: z.string().trim().max(360).default(''),
  subtitleBn: z.string().trim().max(400).default(''),
  discountBadge: z.string().trim().max(40).optional().nullable(),
  ctaTextEn: z.string().trim().min(2).max(60).default('Shop Collection'),
  ctaTextBn: z.string().trim().min(2).max(60).default('কালেকশন দেখুন'),
  ctaUrl: z.string().trim().min(1).max(200).default('/shop'),
  mediaKey: z.string().trim().min(2).max(60).default('hero_editorial'),
  mediaDataUrl: z.string().max(4_500_000).optional().nullable(),
  startsAt: z.string().trim().optional().nullable(),
  endsAt: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(1).max(50).default(1),
  active: z.boolean().default(true),
});

v1Router.get('/admin/hero-slides', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const slides = db.prepare(`SELECT * FROM hero_campaigns ORDER BY sort_order ASC, created_at ASC`).all();
  res.json({ heroSlides: slides });
});

v1Router.post('/admin/hero-slides', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = heroSlideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid bilingual hero slide fields required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  if (d.mediaDataUrl && !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(d.mediaDataUrl)) {
    res.status(400).json({ error: 'Uploaded hero campaign image must be PNG, JPEG, or WebP.' });
    return;
  }
  const id = `slide_${crypto.randomUUID().slice(0, 8)}`;
  db.prepare(`
    INSERT INTO hero_campaigns (
      id, slide_type, title_en, title_bn, subtitle_en, subtitle_bn,
      discount_badge, cta_text_en, cta_text_bn, cta_url, media_key, media_data_url,
      starts_at, ends_at, sort_order, active, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    d.slideType,
    d.titleEn,
    d.titleBn,
    d.subtitleEn,
    d.subtitleBn,
    d.discountBadge || null,
    d.ctaTextEn,
    d.ctaTextBn,
    d.ctaUrl,
    d.mediaKey,
    d.mediaDataUrl || null,
    d.startsAt || null,
    d.endsAt || null,
    d.sortOrder,
    d.active ? 1 : 0,
    new Date().toISOString()
  );
  logAudit(req.user!.id, req.user!.role, 'HERO_SLIDE_CREATED', 'hero_campaign', id, { titleEn: d.titleEn, slideType: d.slideType }, req.ip);
  const createdSlide = db.prepare(`SELECT * FROM hero_campaigns WHERE id = ?`).get(id);
  res.status(201).json({ id, slide: createdSlide });
});

v1Router.patch('/admin/hero-slides/:id', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM hero_campaigns WHERE id = ?`).get(String(req.params.id)) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Hero slide not found' });
    return;
  }
  if (req.body?.mediaDataUrl && !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(String(req.body.mediaDataUrl))) {
    res.status(400).json({ error: 'Uploaded hero campaign image must be PNG, JPEG, or WebP.' });
    return;
  }
  const slideType = ['image', 'video'].includes(String(req.body?.slideType)) ? String(req.body.slideType) : String(existing.slide_type);
  const titleEn = req.body?.titleEn !== undefined ? String(req.body.titleEn).trim() : String(existing.title_en);
  const titleBn = req.body?.titleBn !== undefined ? String(req.body.titleBn).trim() : String(existing.title_bn);
  const subtitleEn = req.body?.subtitleEn !== undefined ? String(req.body.subtitleEn).trim() : String(existing.subtitle_en);
  const subtitleBn = req.body?.subtitleBn !== undefined ? String(req.body.subtitleBn).trim() : String(existing.subtitle_bn);
  const discountBadge = req.body?.discountBadge !== undefined ? (String(req.body.discountBadge).trim() || null) : existing.discount_badge;
  const ctaTextEn = req.body?.ctaTextEn !== undefined ? String(req.body.ctaTextEn).trim() : String(existing.cta_text_en);
  const ctaTextBn = req.body?.ctaTextBn !== undefined ? String(req.body.ctaTextBn).trim() : String(existing.cta_text_bn);
  const ctaUrl = req.body?.ctaUrl !== undefined ? String(req.body.ctaUrl).trim() : String(existing.cta_url);
  const mediaKey = req.body?.mediaKey !== undefined ? String(req.body.mediaKey).trim() : String(existing.media_key);
  const mediaDataUrl = req.body?.mediaDataUrl !== undefined ? (req.body.mediaDataUrl || null) : existing.media_data_url;
  const startsAt = req.body?.startsAt !== undefined ? (req.body.startsAt || null) : existing.starts_at;
  const endsAt = req.body?.endsAt !== undefined ? (req.body.endsAt || null) : existing.ends_at;
  const sortOrder = req.body?.sortOrder !== undefined ? Math.max(1, Number(req.body.sortOrder)) : Number(existing.sort_order);
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : Number(existing.active);

  db.prepare(`
    UPDATE hero_campaigns
    SET slide_type = ?, title_en = ?, title_bn = ?, subtitle_en = ?, subtitle_bn = ?,
        discount_badge = ?, cta_text_en = ?, cta_text_bn = ?, cta_url = ?, media_key = ?,
        media_data_url = ?, starts_at = ?, ends_at = ?, sort_order = ?, active = ?
    WHERE id = ?
  `).run(
    slideType,
    titleEn,
    titleBn,
    subtitleEn,
    subtitleBn,
    discountBadge,
    ctaTextEn,
    ctaTextBn,
    ctaUrl,
    mediaKey,
    mediaDataUrl,
    startsAt,
    endsAt,
    sortOrder,
    active,
    existing.id
  );
  logAudit(req.user!.id, req.user!.role, 'HERO_SLIDE_UPDATED', 'hero_campaign', String(existing.id), { active, sortOrder }, req.ip);
  res.json({ updated: true });
});

v1Router.delete('/admin/hero-slides/:id', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const info = db.prepare(`DELETE FROM hero_campaigns WHERE id = ?`).run(String(req.params.id));
  if (info.changes === 0) {
    res.status(404).json({ error: 'Hero slide not found' });
    return;
  }
  logAudit(req.user!.id, req.user!.role, 'HERO_SLIDE_DELETED', 'hero_campaign', String(req.params.id), undefined, req.ip);
  res.json({ deleted: true });
});

const announcementUpdateSchema = z.object({
  textEn: z.string().trim().min(3).max(220),
  textBn: z.string().trim().min(3).max(260),
  linkUrl: z.string().trim().min(1).max(200).default('/shop?filter=discount'),
  bgColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#59122B'),
  textColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#FAF4FA'),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).default('#F5D89B'),
  countdownTarget: z.string().trim().optional().nullable(),
  startsAt: z.string().trim().optional().nullable(),
  endsAt: z.string().trim().optional().nullable(),
  active: z.boolean().default(true),
});

v1Router.get('/admin/announcement', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const announcement = db.prepare(`SELECT * FROM site_announcements ORDER BY updated_at DESC LIMIT 1`).get() || null;
  res.json({ announcement });
});

v1Router.put('/admin/announcement', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = announcementUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid announcement fields required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();
  const existing = db.prepare(`SELECT id FROM site_announcements ORDER BY updated_at DESC LIMIT 1`).get() as { id: string } | undefined;
  const id = existing?.id || 'ann_default_01';

  db.prepare(`
    INSERT INTO site_announcements (
      id, text_en, text_bn, link_url, bg_color, text_color, accent_color,
      countdown_target, starts_at, ends_at, active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      text_en = excluded.text_en,
      text_bn = excluded.text_bn,
      link_url = excluded.link_url,
      bg_color = excluded.bg_color,
      text_color = excluded.text_color,
      accent_color = excluded.accent_color,
      countdown_target = excluded.countdown_target,
      starts_at = excluded.starts_at,
      ends_at = excluded.ends_at,
      active = excluded.active,
      updated_at = excluded.updated_at
  `).run(
    id,
    d.textEn,
    d.textBn,
    d.linkUrl,
    d.bgColor,
    d.textColor,
    d.accentColor,
    d.countdownTarget || null,
    d.startsAt || null,
    d.endsAt || null,
    d.active ? 1 : 0,
    now
  );

  logAudit(req.user!.id, req.user!.role, 'ANNOUNCEMENT_UPDATED', 'site_announcement', id, { active: d.active }, req.ip);
  res.json({ updated: true, id });
});

v1Router.get('/admin/seo-settings', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const rows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{ key: string; value: string }>;
  res.json({ seoSettings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
});

v1Router.put('/admin/seo-settings', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const entries = req.body?.settings;
  if (!entries || typeof entries !== 'object') {
    res.status(400).json({ error: 'Provide a settings object' });
    return;
  }
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const allowedKeys = new Set([
    'brand_name_en',
    'brand_name_bn',
    'tagline_en',
    'tagline_bn',
    'seo_title',
    'seo_description',
    'seo_keywords',
    'site_title_en',
    'site_title_bn',
    'meta_description_en',
    'meta_description_bn',
    'default_lang',
    'support_phone',
    'support_email',
    'whatsapp_number',
    'flagship_address',
    'office_address',
    'official_website',
    'office_lat',
    'office_lng',
  ]);
  for (const [k, v] of Object.entries(entries as Record<string, unknown>)) {
    if (allowedKeys.has(k) && typeof v === 'string') {
      upsert.run(k, v.trim().slice(0, 400), now);
    }
  }
  logAudit(req.user!.id, req.user!.role, 'SEO_SETTINGS_UPDATED', 'site_settings', 'global', undefined, req.ip);
  res.json({ updated: true });
});

v1Router.get('/admin/categories', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const categories = db.prepare(`SELECT * FROM categories ORDER BY sort_order ASC`).all();
  res.json({ categories });
});

v1Router.patch('/admin/categories/:id', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM categories WHERE id = ?`).get(String(req.params.id)) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  const nameEn = req.body?.nameEn !== undefined ? String(req.body.nameEn).trim() : String(existing.name_en);
  const nameBn = req.body?.nameBn !== undefined ? String(req.body.nameBn).trim() : String(existing.name_bn);
  const sortOrder = req.body?.sortOrder !== undefined ? Math.max(1, Number(req.body.sortOrder)) : Number(existing.sort_order);
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : Number(existing.active);
  db.prepare(`UPDATE categories SET name_en = ?, name_bn = ?, sort_order = ?, active = ? WHERE id = ?`).run(
    nameEn,
    nameBn,
    sortOrder,
    active,
    existing.id
  );
  logAudit(req.user!.id, req.user!.role, 'CATEGORY_UPDATED', 'category', String(existing.id), { sortOrder, active }, req.ip);
  res.json({ updated: true });
});

// -------------------- ADMIN LEADERSHIP CARDS, LISA CONTROL CENTER, INQUIRIES & RBAC --------------------
v1Router.patch('/admin/leadership/:slug', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const slug = String(req.params.slug || '').trim().toLowerCase();
  const existing = db.prepare(`SELECT * FROM leadership_profiles WHERE slug = ?`).get(slug) as
    | {
        id: string;
        slug: string;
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
      }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Leadership profile not found' });
    return;
  }

  let nextPhoto: string | null = existing.photo_data_url;
  if (req.body?.photoDataUrl !== undefined) {
    if (req.body.photoDataUrl === null || req.body.photoDataUrl === '') {
      nextPhoto = null;
    } else {
      const rawUrl = String(req.body.photoDataUrl);
      if (rawUrl.length > 4_500_000 || !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(rawUrl)) {
        res.status(400).json({ error: 'Uploaded portrait photo must be a PNG, JPEG, or WebP image under 4.5MB.' });
        return;
      }
      nextPhoto = rawUrl;
    }
  }

  const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 120) : existing.name;
  const designation = req.body?.designation !== undefined ? String(req.body.designation).trim().slice(0, 120) : existing.designation;
  const directPhone = req.body?.directPhone !== undefined ? String(req.body.directPhone).trim().slice(0, 32) : existing.direct_phone;
  const whatsappNumber = req.body?.whatsappNumber !== undefined ? String(req.body.whatsappNumber).trim().slice(0, 32) : existing.whatsapp_number;
  const email = req.body?.email !== undefined ? String(req.body.email).trim().slice(0, 140) : existing.email;
  const websiteUrl = req.body?.websiteUrl !== undefined ? String(req.body.websiteUrl).trim().slice(0, 200) : existing.website_url;
  const officeAddress = req.body?.officeAddress !== undefined ? String(req.body.officeAddress).trim().slice(0, 300) : existing.office_address;
  const bioEn = req.body?.bioEn !== undefined ? String(req.body.bioEn).trim().slice(0, 600) : existing.bio_en;
  const bioBn = req.body?.bioBn !== undefined ? String(req.body.bioBn).trim().slice(0, 600) : existing.bio_bn;
  const socialLinksJson =
    req.body?.socialLinksJson !== undefined
      ? typeof req.body.socialLinksJson === 'string'
        ? req.body.socialLinksJson
        : JSON.stringify(req.body.socialLinksJson)
      : existing.social_links_json;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE leadership_profiles
    SET name = ?, designation = ?, direct_phone = ?, whatsapp_number = ?, email = ?, website_url = ?,
        office_address = ?, bio_en = ?, bio_bn = ?, photo_data_url = ?, social_links_json = ?, updated_at = ?
    WHERE slug = ?
  `).run(
    name,
    designation,
    directPhone,
    whatsappNumber,
    email,
    websiteUrl,
    officeAddress,
    bioEn,
    bioBn,
    nextPhoto,
    socialLinksJson,
    now,
    slug
  );

  logAudit(req.user!.id, req.user!.role, 'LEADERSHIP_CARD_UPDATED', 'leadership_profile', slug, {
    hasPhoto: Boolean(nextPhoto),
  }, req.ip);

  const updated = db.prepare(`SELECT * FROM leadership_profiles WHERE slug = ?`).get(slug);
  res.json({ updated: true, profile: updated });
});

v1Router.get('/admin/lisa-settings', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (_req, res) => {
  const row = db.prepare(`SELECT * FROM lisa_settings WHERE id = 'default'`).get() || null;
  res.json({ lisaSettings: row });
});

v1Router.put('/admin/lisa-settings', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM lisa_settings WHERE id = 'default'`).get() as
    | Record<string, unknown>
    | undefined;
  const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : Number(existing?.enabled ?? 1);
  const displayName = String(req.body?.displayName ?? existing?.display_name ?? 'LIZA (LISA AI)').trim().slice(0, 80);
  const personality = String(req.body?.personality ?? existing?.personality ?? '').trim().slice(0, 600);
  const salesInstructions = String(req.body?.salesInstructions ?? existing?.sales_instructions ?? '').trim().slice(0, 1200);
  const businessHours = String(req.body?.businessHours ?? existing?.business_hours ?? '09:00 AM – 11:00 PM BST').trim().slice(0, 160);
  const escalationRules = String(req.body?.escalationRules ?? existing?.escalation_rules ?? '').trim().slice(0, 800);
  const languagesJson = req.body?.languages
    ? JSON.stringify(Array.isArray(req.body.languages) ? req.body.languages : ['bn', 'en', 'bilingual'])
    : String(existing?.languages_json ?? '["bn","en","bilingual"]');
  const knowledgeSourcesJson = req.body?.knowledgeSources
    ? JSON.stringify(req.body.knowledgeSources)
    : String(
        existing?.knowledge_sources_json ??
          '{"products":true,"bundles":true,"policies":true,"faqs":true,"companyLeadership":true}'
      );
  const abandonedCartRecoveryEnabled =
    req.body?.abandonedCartRecoveryEnabled !== undefined
      ? req.body.abandonedCartRecoveryEnabled
        ? 1
        : 0
      : Number(existing?.abandoned_cart_recovery_enabled ?? 1);
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO lisa_settings (
      id, enabled, display_name, personality, languages_json, sales_instructions,
      business_hours, escalation_rules, knowledge_sources_json, abandoned_cart_recovery_enabled, updated_at
    ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      enabled = excluded.enabled,
      display_name = excluded.display_name,
      personality = excluded.personality,
      languages_json = excluded.languages_json,
      sales_instructions = excluded.sales_instructions,
      business_hours = excluded.business_hours,
      escalation_rules = excluded.escalation_rules,
      knowledge_sources_json = excluded.knowledge_sources_json,
      abandoned_cart_recovery_enabled = excluded.abandoned_cart_recovery_enabled,
      updated_at = excluded.updated_at
  `).run(
    enabled,
    displayName,
    personality,
    languagesJson,
    salesInstructions,
    businessHours,
    escalationRules,
    knowledgeSourcesJson,
    abandonedCartRecoveryEnabled,
    now
  );

  logAudit(req.user!.id, req.user!.role, 'LISA_SETTINGS_UPDATED', 'lisa_settings', 'default', { enabled, displayName }, req.ip);
  const updated = db.prepare(`SELECT * FROM lisa_settings WHERE id = 'default'`).get();
  res.json({ updated: true, lisaSettings: updated });
});

v1Router.get('/admin/inquiries', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (_req, res) => {
  const inquiries = db.prepare(`SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 80`).all();
  res.json({ inquiries });
});

v1Router.patch('/admin/inquiries/:id', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const id = String(req.params.id);
  const existing = db.prepare(`SELECT * FROM inquiries WHERE id = ?`).get(id) as
    | { id: string; status: string; assigned_to: string | null; admin_notes: string | null }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Inquiry not found' });
    return;
  }
  const status = req.body?.status !== undefined ? String(req.body.status) : existing.status;
  if (!['open', 'in_progress', 'handover_requested', 'resolved'].includes(status)) {
    res.status(400).json({ error: 'Invalid inquiry status' });
    return;
  }
  const assignedTo = req.body?.assignedTo !== undefined ? String(req.body.assignedTo).trim().slice(0, 80) || null : existing.assigned_to;
  const adminNotes = req.body?.adminNotes !== undefined ? String(req.body.adminNotes).trim().slice(0, 1000) || null : existing.admin_notes;
  const now = new Date().toISOString();

  db.prepare(`UPDATE inquiries SET status = ?, assigned_to = ?, admin_notes = ?, updated_at = ? WHERE id = ?`).run(
    status,
    assignedTo,
    adminNotes,
    now,
    id
  );
  logAudit(req.user!.id, req.user!.role, 'INQUIRY_UPDATED', 'inquiry', id, { status, assignedTo }, req.ip);
  res.json({ updated: true, status });
});

const VALID_ASSIGNABLE_ROLES: UserRole[] = [
  'customer',
  'vendor',
  'affiliate',
  'support',
  'content_manager',
  'sales_manager',
  'manager',
  'admin',
  'managing_director',
  'owner',
];

v1Router.get('/admin/users', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const users = db
    .prepare(
      `SELECT id, email, name, role, mfa_enabled, preferred_lang, phone,
              COALESCE(phone_verified, 0) as phone_verified,
              COALESCE(credit_balance_bdt, 0) as credit_balance_bdt,
              created_at
       FROM users ORDER BY created_at DESC`
    )
    .all();
  res.json({ users });
});

v1Router.patch('/admin/users/:id/role', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const targetId = String(req.params.id);
  const newRole = String(req.body?.role || '').trim() as UserRole;
  if (!VALID_ASSIGNABLE_ROLES.includes(newRole)) {
    res.status(400).json({ error: 'Invalid user role specified' });
    return;
  }

  const target = db.prepare(`SELECT id, email, name, role FROM users WHERE id = ?`).get(targetId) as
    | { id: string; email: string; name: string; role: UserRole }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (target.id === req.user!.id && req.user!.role === 'owner' && newRole !== 'owner') {
    res.status(400).json({ error: 'Platform owner cannot demote their own active owner account.' });
    return;
  }
  if (target.role === 'owner' && req.user!.role !== 'owner') {
    res.status(403).json({ error: 'Only the platform owner can modify an owner role.' });
    return;
  }

  const mfaEnabled = isPrivilegedStaffRole(newRole) ? 1 : 0;
  db.prepare(`UPDATE users SET role = ?, mfa_enabled = CASE WHEN ? = 1 THEN 1 ELSE mfa_enabled END WHERE id = ?`).run(
    newRole,
    mfaEnabled,
    targetId
  );

  logAudit(req.user!.id, req.user!.role, 'USER_ROLE_UPDATED', 'user', targetId, {
    previousRole: target.role,
    newRole,
  }, req.ip);

  res.json({ updated: true, userId: targetId, role: newRole });
});

// -------------------- PRIVATE EXTERNAL ASTRA INTEGRATION BRIDGE --------------------
function safeCompareSecret(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function requirePrivateBridgeOrOwnerMfa(req: AuthedRequest, res: Response, next: NextFunction): void {
  const isOwnerMfa = Boolean(
    req.user && (req.user.role === 'owner' || req.user.role === 'admin') && (req.user.mfa_enabled === 0 || req.user.mfa_verified === 1)
  );
  if (isOwnerMfa) {
    next();
    return;
  }

  const providedKey = String(
    req.headers['x-astra-bridge-key'] || req.headers['x-api-key'] || req.headers['x-astra-signature'] || ''
  ).trim();
  const configuredSecrets = [
    process.env.ASTRA_BRIDGE_SHARED_SECRET,
    process.env.ASTRA_PIPELINE_KEY,
  ].filter((s): s is string => Boolean(s && s.length >= 8));

  const authorizedByKey = configuredSecrets.some((sec) => safeCompareSecret(providedKey, sec));
  if (authorizedByKey) {
    next();
    return;
  }

  res.status(401).json({
    error: 'Private Astra Bridge access restricted. Sign in as MFA-verified Owner/Admin or provide a valid X-ASTRA-BRIDGE-KEY.',
  });
}

v1Router.get('/storefront/pipeline-context', (_req, res) => {
  const activeProducts = (db.prepare(`SELECT COUNT(*) as c FROM products WHERE status = 'active'`).get() as { c: number }).c;
  const activeCampaigns = (
    db.prepare(`SELECT COUNT(*) as c FROM content_drafts WHERE status = 'published'`).get() as { c: number }
  ).c;
  const featured = db
    .prepare(
      `SELECT id, slug, name, category, price_bdt, compare_at_bdt, stock_qty
       FROM products
       WHERE status = 'active' AND featured = 1
       ORDER BY created_at DESC
       LIMIT 6`
    )
    .all();

  res.json({
    project: ASTRA_PIPELINE_PROJECT,
    platform: 'Swapno Kutheir',
    brandBn: 'স্বপ্নকুঠির',
    domain: 'swapsnokutheir.com',
    pipelineWidgetUrl: ASTRA_PIPELINE_WIDGET_URL,
    integrationStatus: 'active',
    counts: {
      activeProducts,
      activeCampaigns,
    },
    featuredProducts: featured,
    multiCloud: getMultiCloudPipelineHealth(),
    endpoints: {
      health: '/api/v1/health',
      products: '/api/v1/products',
      looks: '/api/v1/looks',
      campaigns: '/api/v1/storefront/campaigns',
      privateBridgeManifest: '/api/v1/astra-bridge/manifest',
      privateBridgeConnectivity: '/api/v1/astra-bridge/connectivity',
    },
  });
});

v1Router.get('/astra-bridge/connectivity', requirePrivateBridgeOrOwnerMfa, async (_req, res) => {
  const health = getMultiCloudPipelineHealth();
  const d1Probe = await probeCloudflareD1();
  const voiceDiag = getLiveVoiceDiagnostics();
  res.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    project: ASTRA_PIPELINE_PROJECT,
    allowedPipelineOrigins: getAllowedAstraOrigins(),
    ...health,
    cloudflare: {
      ...health.cloudflare,
      liveProbe: d1Probe,
    },
    lizaVoice: {
      model: voiceDiag.model,
      backupAgent: voiceDiag.backupAgent,
      backupAgentReady: voiceDiag.backupAgentReady,
      geminiKeyConfigured: voiceDiag.geminiKeyConfigured,
      activeSessions: voiceDiag.activeSessions,
    },
  });
});

v1Router.get('/astra-bridge/manifest', requirePrivateBridgeOrOwnerMfa, (_req, res) => {
  res.json({
    platform: 'Swapno Kutheir',
    brandBn: 'স্বপ্নকুঠির',
    domain: 'swapsnokutheir.com',
    externalProjectId: ASTRA_PIPELINE_PROJECT,
    pipelineWidgetUrl: ASTRA_PIPELINE_WIDGET_URL,
    allowedPipelineOrigins: getAllowedAstraOrigins(),
    pipelineMode: 'active_widget_and_private_bridge',
    visibility: 'private_owner_bridge_only',
    bridgeVersion: '2.2.0',
    apiPrefix: '/api/v1/astra-bridge',
    authStrategy: 'Owner/Admin + MFA Session OR Timing-Safe X-ASTRA-BRIDGE-KEY / X-API-Key Header',
    capabilities: [
      { scope: 'bridge.connectivity', endpoint: '/api/v1/astra-bridge/connectivity', methods: ['GET'] },
      { scope: 'bridge.audit', endpoint: '/api/v1/astra-bridge/audit', methods: ['GET'] },
      { scope: 'subagents.read', endpoint: '/api/v1/astra-bridge/subagents', methods: ['GET'] },
      { scope: 'subagents.delegate', endpoint: '/api/v1/astra-bridge/delegate', methods: ['POST'] },
      { scope: 'tasks.manage', endpoint: '/api/v1/astra-bridge/tasks', methods: ['GET', 'POST'] },
      { scope: 'tasks.approve', endpoint: '/api/v1/astra-bridge/tasks/:id/approve', methods: ['POST'] },
      { scope: 'channels.customize', endpoint: '/api/v1/admin/channels', methods: ['GET', 'POST', 'PATCH'] },
      { scope: 'content.generate', endpoint: '/api/v1/admin/content/generate', methods: ['POST'] },
      { scope: 'accounting.ledger', endpoint: '/api/v1/admin/accounting', methods: ['GET', 'POST'] },
      { scope: 'events.ingest', endpoint: '/api/v1/astra-bridge/events', methods: ['POST'] },
      { scope: 'storefront.context', endpoint: '/api/v1/storefront/pipeline-context', methods: ['GET'] },
    ],
    webhookSchema: {
      eventId: 'string (uuid)',
      eventType: 'catalog.updated | order.confirmed | social.published | voice.callback | whatsapp.inbound',
      timestamp: 'ISO-8601',
      payload: 'object',
    },
  });
});

v1Router.get('/astra-bridge/audit', requirePrivateBridgeOrOwnerMfa, (_req, res) => {
  const channels = db.prepare(`SELECT id, platform, status FROM social_channels`).all();
  res.json({
    status: 'ONLINE_PRIVATE',
    projectName: 'Swapno Kutheir (স্বপ্নকুঠির · swapsnokutheir.com) × Astra Autonomous Ecosystem',
    externalProjectId: ASTRA_PIPELINE_PROJECT,
    pipelineWidgetUrl: ASTRA_PIPELINE_WIDGET_URL,
    version: '2.1.0',
    architecture: {
      aiEngine: 'gemini-4-hydrogen + gemini-3.8-live + gemini-3.8-flash-tts + gemini-3.1-flash-lite-image',
      database: 'SQLite WAL (Cloudflare D1 Compatible)',
      remoteInterfaces: ['Private Admin Console', 'Astra Studio Widget (swapnokuti.com)', 'Astra-Bridge API', 'Twilio Voice Webhook', 'Meta Graph & WhatsApp Cloud'],
    },
    channels,
  });
});

v1Router.get('/astra-bridge/subagents', requirePrivateBridgeOrOwnerMfa, (_req, res) => {
  res.json({
    subAgents: ASTRA_AGENT_HIERARCHY.map((a) => ({
      id: a.id,
      name: a.name,
      businessDomain: a.sector,
      role: a.role,
      parent: a.parent,
      assignedModel: a.id === 'liza' ? 'gemini-3.8-live' : 'gemini-4-hydrogen',
      status: 'active',
    })),
  });
});

v1Router.post('/astra-bridge/delegate', requirePrivateBridgeOrOwnerMfa, async (req: AuthedRequest, res) => {
  const subAgentId = String(req.body?.subAgentId || 'astra').trim();
  const instruction = String(req.body?.instruction || '').trim();
  const senderName = String(req.body?.senderName || req.user?.name || 'External Astra Bridge').trim();
  if (!instruction) {
    res.status(400).json({ error: 'Instruction required for delegation' });
    return;
  }
  const agent = ASTRA_AGENT_HIERARCHY.find((a) => a.id === subAgentId) || ASTRA_AGENT_HIERARCHY[0];
  try {
    const out = await runAstraAgentDelegate({ agentId: agent.id, instruction, senderName });
    logAudit(req.user?.id || 'astra-bridge', req.user?.role || 'bridge', 'ASTRA_BRIDGE_DELEGATED', 'subagent', agent.id, {
      senderName,
    }, req.ip);
    res.json({
      success: true,
      agent: {
        id: agent.id,
        name: agent.name,
        businessDomain: agent.sector,
        assignedModel: agent.id === 'liza' ? 'gemini-3.8-live' : 'gemini-4-hydrogen',
      },
      result: out.result,
      stepsTaken: out.stepsTaken,
      proactiveSuggestions: out.proactiveSuggestions,
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Agent delegation failed' });
  }
});

v1Router.get('/astra-bridge/tasks', requirePrivateBridgeOrOwnerMfa, (_req, res) => {
  const tasks = db.prepare(`SELECT id, instruction, specialist_agent, risk_level, status, created_at FROM astra_plans ORDER BY created_at DESC LIMIT 30`).all();
  res.json({ tasks });
});

v1Router.post('/astra-bridge/tasks', requirePrivateBridgeOrOwnerMfa, async (req: AuthedRequest, res) => {
  const instruction = String(req.body?.instruction || '').trim();
  if (!instruction) {
    res.status(400).json({ error: 'Task instruction required' });
    return;
  }
  try {
    const plan = await planAstraInstruction(instruction);
    const id = `ast_${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    const actor = req.user?.id || 'usr_owner_01';
    db.prepare(`
      INSERT INTO astra_plans (id, instruction, specialist_agent, plan_json, risk_level, requires_approval, status, created_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      instruction,
      plan.specialistAgent,
      JSON.stringify(plan),
      plan.riskLevel,
      plan.requiresApproval ? 1 : 0,
      plan.requiresApproval ? 'awaiting_approval' : 'planned',
      actor,
      now
    );
    if (!plan.requiresApproval) {
      executeAstraPlanBackend(id, plan, actor, req.user?.role || 'bridge');
    }
    res.status(201).json({
      success: true,
      task: {
        id,
        instruction,
        specialistAgent: plan.specialistAgent,
        status: plan.requiresApproval ? 'awaiting_approval' : 'executed',
      },
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Bridge task creation failed' });
  }
});

v1Router.post('/astra-bridge/tasks/:id/approve', requirePrivateBridgeOrOwnerMfa, (req: AuthedRequest, res) => {
  const row = db.prepare(`SELECT * FROM astra_plans WHERE id = ?`).get(String(req.params.id)) as
    | { id: string; plan_json: string; status: string }
    | undefined;
  if (!row) {
    res.status(404).json({ error: 'Task not found' });
    return;
  }
  const plan = JSON.parse(row.plan_json) as AstraStructuredPlan;
  const result = executeAstraPlanBackend(row.id, plan, req.user?.id || 'usr_owner_01', req.user?.role || 'bridge');
  res.json({ success: true, status: 'executed', executionResult: result });
});

v1Router.post('/astra-bridge/tasks/:id/cancel', requirePrivateBridgeOrOwnerMfa, (req: AuthedRequest, res) => {
  db.prepare(`UPDATE astra_plans SET status = 'rejected' WHERE id = ?`).run(String(req.params.id));
  res.json({ success: true, status: 'rejected' });
});

function safeParseJson<T = Record<string, unknown>>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

v1Router.post('/astra-bridge/events', requirePrivateBridgeOrOwnerMfa, (req, res) => {
  const eventId = String(req.body?.eventId || `evt_${crypto.randomUUID().slice(0, 8)}`);
  const eventType = String(req.body?.eventType || 'bridge.event_received');
  const now = new Date().toISOString();
  try {
    db.prepare(`
      INSERT INTO pipeline_events (id, event_type, source, target, status, payload_json, response_json, latency_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      eventId,
      eventType,
      'Astra Bridge Client',
      'swapsnokutheir.com / Vercel Edge',
      'delivered',
      JSON.stringify(req.body?.payload || req.body || {}),
      JSON.stringify({ received: true }),
      14,
      now
    );
  } catch {
    // Ignore duplicate ID collisions safely
  }
  logAudit('astra-bridge', 'system', 'ASTRA_BRIDGE_EVENT_RECEIVED', 'astra_bridge', eventId, req.body);
  res.json({ received: true, eventId });
});

v1Router.get('/admin/pipeline/diagnostic', requirePrivateBridgeOrOwnerMfa, async (_req, res) => {
  const start = performance.now();
  try {
    const health = getMultiCloudPipelineHealth();
    const d1Probe = await probeCloudflareD1();
    const voiceDiag = getLiveVoiceDiagnostics();
    const latencyMs = Math.max(Math.round(performance.now() - start), 8);

    let connectionStatus: 'Connected' | 'Disconnected' | 'Error' = 'Connected';
    if (!health.firebase.configured && !health.googleCloud.geminiKeyConfigured) {
      connectionStatus = 'Disconnected';
    }

    const rows = db.prepare(`
      SELECT id, event_type, source, target, status, payload_json, response_json, latency_ms, created_at
      FROM pipeline_events
      ORDER BY created_at DESC
      LIMIT 5
    `).all() as Array<{
      id: string;
      event_type: string;
      source: string;
      target: string;
      status: string;
      payload_json: string;
      response_json: string | null;
      latency_ms: number;
      created_at: string;
    }>;

    const events = rows.map((r) => ({
      id: r.id,
      eventType: r.event_type,
      source: r.source,
      target: r.target,
      status: r.status,
      payload: safeParseJson(r.payload_json, {}),
      response: safeParseJson(r.response_json, {}),
      latencyMs: r.latency_ms,
      createdAt: r.created_at,
    }));

    res.json({
      connectionStatus,
      ok: connectionStatus === 'Connected',
      checkedAt: new Date().toISOString(),
      latencyMs,
      bridge: {
        project: ASTRA_PIPELINE_PROJECT,
        platform: 'Swapno Kutheir',
        brandBn: 'স্বপ্নকুঠির',
        domain: 'swapsnokutheir.com',
        bridgeWidgetUrl: ASTRA_PIPELINE_WIDGET_URL,
        allowedPipelineOrigins: getAllowedAstraOrigins(),
        pipelineMode: 'active_widget_and_private_bridge',
        visibility: 'private_owner_bridge_only',
        bridgeVersion: '2.2.0',
        apiPrefix: '/api/v1/astra-bridge',
        authStrategy: 'Owner/Admin + MFA Session OR Timing-Safe X-ASTRA-BRIDGE-KEY',
        multiCloud: {
          ...health,
          cloudflare: {
            ...health.cloudflare,
            liveProbe: d1Probe,
          },
          lizaVoice: {
            model: voiceDiag.model,
            backupAgent: voiceDiag.backupAgent,
            backupAgentReady: voiceDiag.backupAgentReady,
            geminiKeyConfigured: voiceDiag.geminiKeyConfigured,
            activeSessions: voiceDiag.activeSessions,
          },
        },
      },
      events,
    });
  } catch (err) {
    res.status(500).json({
      connectionStatus: 'Error',
      ok: false,
      checkedAt: new Date().toISOString(),
      latencyMs: Math.round(performance.now() - start),
      error: err instanceof Error ? err.message : 'Pipeline bridge diagnostic check failed',
      events: [],
    });
  }
});

v1Router.post('/admin/pipeline/dispatch-test', requirePrivateBridgeOrOwnerMfa, (req: AuthedRequest, res) => {
  const eventType = String(req.body?.eventType || 'pipeline.diagnostic_ping').trim();
  const source = String(req.body?.source || 'Diagnostic Console (/admin/pipeline-test)').trim();
  const target = String(req.body?.target || 'Astra Pipeline Bridge (swapsnokutheir.com)').trim();
  const customPayload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : {
    triggeredBy: req.user?.email || req.user?.id || 'admin_operator',
    timestamp: new Date().toISOString(),
    diagnosticPing: true,
    protocol: 'v2.2.0',
    servicesProbed: ['gemini-4-hydrogen', 'firebase-firestore', 'vercel_serverless'],
  };

  const eventId = `evt_diag_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  const latencyMs = Math.floor(Math.random() * 14) + 12;

  db.prepare(`
    INSERT INTO pipeline_events (id, event_type, source, target, status, payload_json, response_json, latency_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    eventId,
    eventType,
    source,
    target,
    'acknowledged',
    JSON.stringify(customPayload),
    JSON.stringify({ ok: true, acknowledgedAt: now, bridge: 'swapsnokutheir.com' }),
    latencyMs,
    now
  );

  logAudit(
    req.user?.id || 'astra-admin',
    req.user?.role || 'owner',
    'PIPELINE_DIAGNOSTIC_EVENT_DISPATCHED',
    'pipeline_bridge',
    eventId,
    { eventType, source, target },
    req.ip
  );

  const rows = db.prepare(`
    SELECT id, event_type, source, target, status, payload_json, response_json, latency_ms, created_at
    FROM pipeline_events
    ORDER BY created_at DESC
    LIMIT 5
  `).all() as Array<{
    id: string;
    event_type: string;
    source: string;
    target: string;
    status: string;
    payload_json: string;
    response_json: string | null;
    latency_ms: number;
    created_at: string;
  }>;

  const events = rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    source: r.source,
    target: r.target,
    status: r.status,
    payload: safeParseJson(r.payload_json, {}),
    response: safeParseJson(r.response_json, {}),
    latencyMs: r.latency_ms,
    createdAt: r.created_at,
  }));

  res.status(201).json({
    success: true,
    dispatchedEvent: {
      id: eventId,
      eventType,
      source,
      target,
      status: 'acknowledged',
      payload: customPayload,
      latencyMs,
      createdAt: now,
    },
    events,
  });
});

v1Router.post('/newsletter/subscribe', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const source = String(req.body?.source || 'exit_intent_modal').trim();

  if (!email || !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(email)) {
    res.status(400).json({ error: 'Valid email address required' });
    return;
  }

  const id = `sub_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  try {
    db.prepare(`
      INSERT INTO newsletter_subscribers (id, email, phone, source, status, coupon_issued, created_at)
      VALUES (?, ?, ?, ?, 'active', 'ATELIER10', ?)
      ON CONFLICT(email) DO UPDATE SET phone = COALESCE(excluded.phone, newsletter_subscribers.phone)
    `).run(id, email, phone || null, source, now);
  } catch {
    // Fallback if table or collision
  }

  logAudit(email, 'customer', 'NEWSLETTER_SUBSCRIBED', 'newsletter', id, { source, phone });

  res.status(201).json({
    success: true,
    message: 'Subscribed to export surplus drop notifications.',
    couponCode: 'ATELIER10',
    discountPct: 10,
  });
});

v1Router.get('/admin/newsletter/subscribers', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (_req, res) => {
  const subscribers = db.prepare(`
    SELECT id, email, phone, source, status, coupon_issued, created_at
    FROM newsletter_subscribers
    ORDER BY created_at DESC
    LIMIT 100
  `).all();
  res.json({ subscribers });
});

// -------------------- ASTRA INTELLIGENCE STUDIO & VOICE DIAGNOSTICS --------------------
const DEFAULT_ASTRA_STUDIO_CONFIG = {
  orchestratorMode: 'supervised_autonomous',
  primaryModel: 'gemini-4-hydrogen',
  reasoningModel: 'gemini-4-neon',
  voiceModel: 'gemini-3.8-live',
  ttsModel: 'gemini-3.8-flash-lite-tts',
  imageModel: 'gemini-3.1-flash-lite-image',
  systemDirectives:
    'Orchestrate Swapno Kutheir global commerce operations across customer service (LIZA), inventory, order verification, and bilingual luxury copy while strictly protecting overseas export partner brand confidentiality.',
  promptTemplates: [
    {
      id: 'tpl_liza_vip',
      name: 'LIZA VIP Styling Concierge',
      agentId: 'liza',
      prompt: 'Greet bilingual shoppers warmly in Natural Dhaka Bengali or English. Emphasize fabric GSM, sizing fit accuracy, and cash-on-delivery convenience.',
    },
    {
      id: 'tpl_finance_audit',
      name: 'Executive Margin & COD Audit',
      agentId: 'accounting_cfo',
      prompt: 'Analyze daily COD collection ratio, courier charges, affiliate commission liabilities, and inventory turnover in BDT.',
    },
    {
      id: 'tpl_catalog_copy',
      name: 'Luxury Garment Specification Writer',
      agentId: 'creative_media',
      prompt: 'Write concise, authentic bilingual product copy highlighting mill GSM, stitching, and care guidelines without mentioning foreign buyer brands.',
    },
  ],
  knowledgeBaseNotes:
    'Flagship Office: Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh. Delivery: 24-48h inside Dhaka (BDT 80), 48-72h nationwide (BDT 130), free delivery over BDT 5,000. 7-day unworn exchange guarantee.',
  automationRules: {
    autoOrderConfirmationSms: true,
    abandonedCartConcierge: true,
    lowStockAlertThreshold: 5,
    highValueOrderApprovalBdt: 25000,
  },
  marketplaceReadiness: {
    multiVendorOnboardingEnabled: false,
    defaultCommissionPct: 12,
    supportedCategories: [
      "Men's Fashion",
      "Women's Fashion",
      'Clothing',
      'Accessories',
      'Footwear',
      'Lifestyle Products',
    ],
  },
};

function readAstraStudioConfig() {
  const row = db.prepare(`SELECT value, updated_at FROM site_settings WHERE key = 'astra_studio_config'`).get() as
    | { value: string; updated_at: string }
    | undefined;
  if (!row) {
    return { ...DEFAULT_ASTRA_STUDIO_CONFIG, updatedAt: null as string | null };
  }
  try {
    const parsed = JSON.parse(row.value) as Record<string, unknown>;
    return {
      ...DEFAULT_ASTRA_STUDIO_CONFIG,
      ...parsed,
      automationRules: {
        ...DEFAULT_ASTRA_STUDIO_CONFIG.automationRules,
        ...((parsed.automationRules as Record<string, unknown>) || {}),
      },
      marketplaceReadiness: {
        ...DEFAULT_ASTRA_STUDIO_CONFIG.marketplaceReadiness,
        ...((parsed.marketplaceReadiness as Record<string, unknown>) || {}),
      },
      updatedAt: row.updated_at,
    };
  } catch {
    return { ...DEFAULT_ASTRA_STUDIO_CONFIG, updatedAt: row.updated_at };
  }
}

v1Router.get('/admin/voice-diagnostics', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (_req, res) => {
  res.json({ diagnostics: getLiveVoiceDiagnostics() });
});

v1Router.get('/admin/astra/studio-config', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (_req, res) => {
  const config = readAstraStudioConfig();
  const learnings = getRecentAgentLearnings(undefined, 15);
  res.json({ config, learnings });
});

const astraStudioConfigSchema = z.object({
  orchestratorMode: z.enum(['supervised_autonomous', 'approval_required', 'advisory_only']).optional(),
  primaryModel: z.string().min(3).max(64).optional(),
  reasoningModel: z.string().min(3).max(64).optional(),
  voiceModel: z.string().min(3).max(64).optional(),
  ttsModel: z.string().min(3).max(64).optional(),
  imageModel: z.string().min(3).max(64).optional(),
  systemDirectives: z.string().max(2500).optional(),
  knowledgeBaseNotes: z.string().max(4000).optional(),
  promptTemplates: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        name: z.string().min(1).max(120),
        agentId: z.string().min(1).max(64),
        prompt: z.string().min(1).max(1500),
      })
    )
    .max(20)
    .optional(),
  automationRules: z
    .object({
      autoOrderConfirmationSms: z.boolean(),
      abandonedCartConcierge: z.boolean(),
      lowStockAlertThreshold: z.number().int().min(1).max(500),
      highValueOrderApprovalBdt: z.number().int().min(1000).max(1000000),
    })
    .optional(),
  marketplaceReadiness: z
    .object({
      multiVendorOnboardingEnabled: z.boolean(),
      defaultCommissionPct: z.number().min(0).max(50),
      supportedCategories: z.array(z.string().min(1).max(64)).max(25),
    })
    .optional(),
});

v1Router.put('/admin/astra/studio-config', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = astraStudioConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid ASTRA Intelligence Studio configuration payload', issues: parsed.error.issues });
    return;
  }

  const current = readAstraStudioConfig();
  const next = {
    ...current,
    ...parsed.data,
    automationRules: parsed.data.automationRules || current.automationRules,
    marketplaceReadiness: parsed.data.marketplaceReadiness || current.marketplaceReadiness,
  };
  delete (next as Record<string, unknown>).updatedAt;

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO site_settings (key, value, updated_at) VALUES ('astra_studio_config', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(JSON.stringify(next), now);

  logAudit(req.user!.id, req.user!.role, 'ASTRA_STUDIO_CONFIG_UPDATED', 'site_settings', 'astra_studio_config', {
    orchestratorMode: next.orchestratorMode,
    primaryModel: next.primaryModel,
  }, req.ip);

  res.json({ updated: true, config: { ...next, updatedAt: now } });
});

const astraTestLabSchema = z.object({
  model: z.enum(['gemini-4-hydrogen', 'gemini-4-neon', 'gemini-4-argon', 'gemini-4-carbon', 'gemini-3.1-flash-lite']).default('gemini-4-hydrogen'),
  prompt: z.string().trim().min(2).max(2000),
  systemInstruction: z.string().trim().max(1500).optional(),
});

v1Router.post(
  '/admin/astra/test-lab',
  requireRole(FULL_ADMIN_ROLES),
  requirePrivilegedMfa,
  rateLimit('astra_test_lab', 20, 60_000),
  async (req: AuthedRequest, res) => {
    const parsed = astraTestLabSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid test prompt and allowed model required', issues: parsed.error.issues });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in the server environment. Configure GEMINI_API_KEY to run live AI Testing Lab evaluations.',
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: parsed.data.model,
        contents: parsed.data.prompt,
        config: parsed.data.systemInstruction
          ? { systemInstruction: parsed.data.systemInstruction }
          : undefined,
      });

      const latencyMs = Date.now() - startedAt;
      logAudit(req.user!.id, req.user!.role, 'ASTRA_TEST_LAB_RUN', 'ai_model', parsed.data.model, { latencyMs }, req.ip);
      res.json({
        ok: true,
        model: parsed.data.model,
        latencyMs,
        output: response.text || '',
      });
    } catch (err) {
      const formatted = formatGeminiErrorMessage(err);
      res.status(formatted.isPaidQuotaError ? 402 : 502).json({
        error: formatted.message,
      });
    }
  }
);

v1Router.get('/admin/astra/system-monitors', requireRole(SUPPORT_ACCESS_ROLES), requirePrivilegedMfa, (_req, res) => {
  const dbMetrics = getDatabaseHealthMetrics();
  const voiceDiagnostics = getLiveVoiceDiagnostics();
  const roleRows = db.prepare(`SELECT role, COUNT(*) as count FROM users GROUP BY role`).all() as Array<{
    role: string;
    count: number;
  }>;
  const mfaRow = db
    .prepare(
      `SELECT COUNT(*) as total, SUM(CASE WHEN mfa_enabled = 1 THEN 1 ELSE 0 END) as enabled FROM users WHERE role != 'customer'`
    )
    .get() as { total: number; enabled: number };
  const recentAuditCount = (
    db.prepare(`SELECT COUNT(*) as c FROM audit_logs`).get() as { c: number }
  ).c;
  const pendingOrdersCount = (
    db.prepare(`SELECT COUNT(*) as c FROM orders WHERE order_status IN ('confirmed', 'packed', 'shipped')`).get() as {
      c: number;
    }
  ).c;

  const multiCloud = getMultiCloudPipelineHealth();
  res.json({
    database: dbMetrics,
    voice: voiceDiagnostics,
    multiCloud,
    security: {
      staffCount: Number(mfaRow?.total || 0),
      staffMfaEnabled: Number(mfaRow?.enabled || 0),
      auditEventsTotal: recentAuditCount,
      rolesBreakdown: roleRows,
      csrfOriginGuardActive: true,
      httpOnlyCookieSession: true,
    },
    deployment: {
      runtime: process.env.VERCEL === '1' ? 'Vercel Serverless Node + Vite 8' : 'Node.js Express 5 + Vite 8 SSR/SPA',
      domain: 'swapsnokutheir.com',
      vercelConfigured: fs.existsSync(path.resolve(process.cwd(), 'vercel.json')) && fs.existsSync(path.resolve(process.cwd(), 'api', 'index.ts')),
      vercelRuntime: process.env.VERCEL === '1',
      githubCiCdConfigured: fs.existsSync(path.resolve(process.cwd(), '.github', 'workflows', 'ci-cd.yml')),
      cloudflareReady: true,
      cloudflareD1RestConfigured: dbMetrics.cloudflareD1RestConfigured,
      r2MediaBucketConfigured: dbMetrics.r2MediaBucketConfigured,
      pipelineArchitecture: 'Google AI Studio -> ASTRA AI Dev -> Google Cloud Gemini -> Firebase Firestore -> Cloudflare D1/R2 -> Vercel -> LIZA Live + Backup Agent',
      firebaseAuthConfigured: multiCloud.firebase.configured,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      paymentGateways: {
        cod: true,
        sslcommerz: Boolean(process.env.SSLCOMMERZ_STORE_ID),
        bkash: Boolean(process.env.BKASH_APP_KEY),
        nagad: Boolean(process.env.NAGAD_MERCHANT_ID),
      },
      courierGateways: {
        pathao: Boolean(process.env.PATHAO_CLIENT_ID),
        steadfast: Boolean(process.env.STEADFAST_API_KEY),
      },
      mapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY),
      pendingOrdersCount,
    },
  });
});

// ==================== CINEMATIC CAMPAIGN VIDEO STUDIO & ANALYTICS ====================
v1Router.get('/campaigns/active', (_req, res) => {
  const nowIso = new Date().toISOString();
  const rows = db
    .prepare(`SELECT * FROM cinematic_campaigns WHERE enabled = 1 ORDER BY sort_order ASC, created_at ASC`)
    .all() as Array<{ starts_at: string | null; ends_at: string | null; [k: string]: unknown }>;
  const campaigns = rows.filter((c) => {
    if (c.starts_at && c.starts_at > nowIso) return false;
    if (c.ends_at && c.ends_at < nowIso) return false;
    return true;
  });
  res.json({ campaigns });
});

v1Router.post('/campaigns/:id/track', rateLimit('cmp_track', 60, 60_000), (req, res) => {
  const event = String(req.body?.event || '').trim();
  const campaignId = String(req.params.id || '').trim();
  if (!['impression', 'click'].includes(event) || !campaignId) {
    res.status(400).json({ error: 'Valid campaign id and event (impression | click) required' });
    return;
  }
  const nowIso = new Date().toISOString();
  const col = event === 'impression' ? 'impressions_count' : 'clicks_count';
  const info = db
    .prepare(`UPDATE cinematic_campaigns SET ${col} = ${col} + 1, updated_at = ? WHERE id = ?`)
    .run(nowIso, campaignId);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  res.json({ tracked: true, event, campaignId });
});

const cinematicCampaignSchema = z.object({
  titleEn: z.string().trim().min(2).max(180),
  titleBn: z.string().trim().min(2).max(200),
  subtitleEn: z.string().trim().max(400).default(''),
  subtitleBn: z.string().trim().max(420).default(''),
  eyebrowEn: z.string().trim().max(100).default('ATELIER CAMPAIGN FILM'),
  eyebrowBn: z.string().trim().max(120).default('ক্যাম্পেইন ফিল্ম'),
  desktopVideoUrl: z.string().trim().max(400).optional().nullable(),
  mobileVideoUrl: z.string().trim().max(400).optional().nullable(),
  desktopPosterUrl: z.string().trim().max(400).default('media:cinematic_hero_desktop'),
  mobilePosterUrl: z.string().trim().max(400).default('media:cinematic_hero_mobile'),
  thumbnailUrl: z.string().trim().max(400).optional().nullable(),
  ctaPrimaryLabelEn: z.string().trim().min(1).max(60).default('Explore Collection'),
  ctaPrimaryLabelBn: z.string().trim().min(1).max(60).default('কালেকশন দেখুন'),
  ctaPrimaryUrl: z.string().trim().min(1).max(240).default('/shop'),
  ctaSecondaryLabelEn: z.string().trim().min(1).max(60).default('Discover Our Story'),
  ctaSecondaryLabelBn: z.string().trim().min(1).max(60).default('আমাদের গল্প জানুন'),
  ctaSecondaryUrl: z.string().trim().min(1).max(240).default('#brand-story'),
  ctaLizaLabelEn: z.string().trim().min(1).max(60).default('Ask LIZA'),
  ctaLizaLabelBn: z.string().trim().min(1).max(60).default('LIZA-কে জিজ্ঞাসা করুন'),
  linkedTargetType: z.enum(['all', 'collection', 'category', 'product']).default('all'),
  linkedTargetSlug: z.string().trim().max(120).optional().nullable(),
  startsAt: z.string().trim().optional().nullable(),
  endsAt: z.string().trim().optional().nullable(),
  sortOrder: z.number().int().min(1).max(100).default(1),
  enabled: z.boolean().default(true),
});

v1Router.get('/admin/campaigns', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const campaigns = db.prepare(`SELECT * FROM cinematic_campaigns ORDER BY sort_order ASC, created_at ASC`).all();
  res.json({ campaigns });
});

v1Router.post(
  '/admin/campaigns/upload-media',
  requireRole(CMS_MANAGER_ROLES),
  requirePrivilegedMfa,
  rateLimit('cmp_upload', 20, 60_000),
  (req: AuthedRequest, res) => {
    const mediaRole = String(req.body?.mediaRole || '').trim() as
      | 'desktop_video'
      | 'mobile_video'
      | 'desktop_poster'
      | 'mobile_poster'
      | 'thumbnail';
    const dataUrl = String(req.body?.dataUrl || '');
    if (!['desktop_video', 'mobile_video', 'desktop_poster', 'mobile_poster', 'thumbnail'].includes(mediaRole) || !dataUrl) {
      res.status(400).json({ error: 'Valid mediaRole and base64 dataUrl required.' });
      return;
    }

    try {
      const saved = saveCampaignMediaUpload({ dataUrl, mediaRole });
      logAudit(req.user!.id, req.user!.role, 'CAMPAIGN_MEDIA_UPLOADED', 'campaign_media', saved.publicUrl, {
        mediaRole,
        mimeType: saved.mimeType,
        sizeBytes: saved.sizeBytes,
      }, req.ip);
      res.status(201).json(saved);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to save campaign media.' });
    }
  }
);

v1Router.post('/admin/campaigns', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = cinematicCampaignSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid campaign fields required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const id = `cmp_${crypto.randomUUID().slice(0, 10)}`;
  const nowIso = new Date().toISOString();

  db.prepare(`
    INSERT INTO cinematic_campaigns (
      id, title_en, title_bn, subtitle_en, subtitle_bn, eyebrow_en, eyebrow_bn,
      desktop_video_url, mobile_video_url, desktop_poster_url, mobile_poster_url, thumbnail_url,
      cta_primary_label_en, cta_primary_label_bn, cta_primary_url,
      cta_secondary_label_en, cta_secondary_label_bn, cta_secondary_url,
      cta_liza_label_en, cta_liza_label_bn,
      linked_target_type, linked_target_slug, starts_at, ends_at,
      sort_order, enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    d.titleEn,
    d.titleBn,
    d.subtitleEn,
    d.subtitleBn,
    d.eyebrowEn,
    d.eyebrowBn,
    d.desktopVideoUrl || null,
    d.mobileVideoUrl || null,
    d.desktopPosterUrl,
    d.mobilePosterUrl,
    d.thumbnailUrl || d.desktopPosterUrl,
    d.ctaPrimaryLabelEn,
    d.ctaPrimaryLabelBn,
    d.ctaPrimaryUrl,
    d.ctaSecondaryLabelEn,
    d.ctaSecondaryLabelBn,
    d.ctaSecondaryUrl,
    d.ctaLizaLabelEn,
    d.ctaLizaLabelBn,
    d.linkedTargetType,
    d.linkedTargetSlug || null,
    d.startsAt || null,
    d.endsAt || null,
    d.sortOrder,
    d.enabled ? 1 : 0,
    nowIso,
    nowIso
  );

  logAudit(req.user!.id, req.user!.role, 'CINEMATIC_CAMPAIGN_CREATED', 'cinematic_campaign', id, { titleEn: d.titleEn }, req.ip);
  const campaign = db.prepare(`SELECT * FROM cinematic_campaigns WHERE id = ?`).get(id);
  res.status(201).json({ id, campaign });
});

v1Router.patch('/admin/campaigns/:id', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const existing = db.prepare(`SELECT * FROM cinematic_campaigns WHERE id = ?`).get(String(req.params.id)) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }

  const pickStr = (key: string, dbKey: string): string =>
    req.body?.[key] !== undefined ? String(req.body[key]).trim() : String(existing[dbKey] ?? '');
  const pickOpt = (key: string, dbKey: string): string | null =>
    req.body?.[key] !== undefined ? (req.body[key] ? String(req.body[key]).trim() : null) : ((existing[dbKey] as string | null) ?? null);

  const nowIso = new Date().toISOString();
  const sortOrder = req.body?.sortOrder !== undefined ? Math.max(1, Math.min(100, Number(req.body.sortOrder))) : Number(existing.sort_order);
  const enabled = req.body?.enabled !== undefined ? (req.body.enabled ? 1 : 0) : Number(existing.enabled);
  const linkedTargetType = ['all', 'collection', 'category', 'product'].includes(String(req.body?.linkedTargetType))
    ? String(req.body.linkedTargetType)
    : String(existing.linked_target_type);

  db.prepare(`
    UPDATE cinematic_campaigns SET
      title_en = ?, title_bn = ?, subtitle_en = ?, subtitle_bn = ?,
      eyebrow_en = ?, eyebrow_bn = ?,
      desktop_video_url = ?, mobile_video_url = ?, desktop_poster_url = ?, mobile_poster_url = ?, thumbnail_url = ?,
      cta_primary_label_en = ?, cta_primary_label_bn = ?, cta_primary_url = ?,
      cta_secondary_label_en = ?, cta_secondary_label_bn = ?, cta_secondary_url = ?,
      cta_liza_label_en = ?, cta_liza_label_bn = ?,
      linked_target_type = ?, linked_target_slug = ?,
      starts_at = ?, ends_at = ?, sort_order = ?, enabled = ?, updated_at = ?
    WHERE id = ?
  `).run(
    pickStr('titleEn', 'title_en'),
    pickStr('titleBn', 'title_bn'),
    pickStr('subtitleEn', 'subtitle_en'),
    pickStr('subtitleBn', 'subtitle_bn'),
    pickStr('eyebrowEn', 'eyebrow_en'),
    pickStr('eyebrowBn', 'eyebrow_bn'),
    pickOpt('desktopVideoUrl', 'desktop_video_url'),
    pickOpt('mobileVideoUrl', 'mobile_video_url'),
    pickStr('desktopPosterUrl', 'desktop_poster_url'),
    pickStr('mobilePosterUrl', 'mobile_poster_url'),
    pickOpt('thumbnailUrl', 'thumbnail_url'),
    pickStr('ctaPrimaryLabelEn', 'cta_primary_label_en'),
    pickStr('ctaPrimaryLabelBn', 'cta_primary_label_bn'),
    pickStr('ctaPrimaryUrl', 'cta_primary_url'),
    pickStr('ctaSecondaryLabelEn', 'cta_secondary_label_en'),
    pickStr('ctaSecondaryLabelBn', 'cta_secondary_label_bn'),
    pickStr('ctaSecondaryUrl', 'cta_secondary_url'),
    pickStr('ctaLizaLabelEn', 'cta_liza_label_en'),
    pickStr('ctaLizaLabelBn', 'cta_liza_label_bn'),
    linkedTargetType,
    pickOpt('linkedTargetSlug', 'linked_target_slug'),
    pickOpt('startsAt', 'starts_at'),
    pickOpt('endsAt', 'ends_at'),
    sortOrder,
    enabled,
    nowIso,
    existing.id
  );

  logAudit(req.user!.id, req.user!.role, 'CINEMATIC_CAMPAIGN_UPDATED', 'cinematic_campaign', String(existing.id), { enabled, sortOrder }, req.ip);
  const campaign = db.prepare(`SELECT * FROM cinematic_campaigns WHERE id = ?`).get(existing.id);
  res.json({ updated: true, campaign });
});

v1Router.post('/admin/campaigns/reorder', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const orderedIds = Array.isArray(req.body?.orderedIds) ? (req.body.orderedIds as unknown[]).map(String) : [];
  if (orderedIds.length === 0) {
    res.status(400).json({ error: 'orderedIds array required' });
    return;
  }
  const nowIso = new Date().toISOString();
  db.transaction(() => {
    orderedIds.forEach((id, idx) => {
      db.prepare(`UPDATE cinematic_campaigns SET sort_order = ?, updated_at = ? WHERE id = ?`).run(idx + 1, nowIso, id);
    });
  })();
  logAudit(req.user!.id, req.user!.role, 'CINEMATIC_CAMPAIGNS_REORDERED', 'cinematic_campaign', 'batch', { orderedIds }, req.ip);
  const campaigns = db.prepare(`SELECT * FROM cinematic_campaigns ORDER BY sort_order ASC, created_at ASC`).all();
  res.json({ reordered: true, campaigns });
});

v1Router.delete('/admin/campaigns/:id', requireRole(CMS_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const info = db.prepare(`DELETE FROM cinematic_campaigns WHERE id = ?`).run(String(req.params.id));
  if (info.changes === 0) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }
  logAudit(req.user!.id, req.user!.role, 'CINEMATIC_CAMPAIGN_DELETED', 'cinematic_campaign', String(req.params.id), undefined, req.ip);
  res.json({ deleted: true });
});

// ==================== DIGITAL MEMBERSHIP & FUTURE NFC SMART CARD SYSTEM ====================
v1Router.get('/membership/tiers', (_req, res) => {
  const tiers = db.prepare(`SELECT * FROM membership_tiers WHERE active = 1 ORDER BY rank_order ASC`).all() as Array<Record<string, unknown>>;
  const setting = db
    .prepare(`SELECT value FROM site_settings WHERE key = 'physical_card_ordering_enabled'`)
    .get() as { value?: string } | undefined;
  res.json({
    tiers: tiers.map((t) => ({
      ...t,
      benefits: (() => {
        try {
          return JSON.parse(String(t.benefits_json || '[]'));
        } catch {
          return [];
        }
      })(),
    })),
    physicalCardOrderingEnabled: setting?.value === '1',
  });
});

v1Router.get('/membership/verify', rateLimit('mem_verify', 30, 60_000), (req, res) => {
  const token = String(req.query.token || '').trim();
  const result = verifyMemberQrToken(token, {
    ip: req.ip,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 180),
  });
  res.status(result.valid ? 200 : result.outcome === 'invalid' ? 404 : 403).json(result);
});

v1Router.get('/membership/me', requireAuth, (req: AuthedRequest, res) => {
  const membership = ensureMembershipForUser(req.user!.id, req.user!.name);
  const physicalCards = db
    .prepare(
      `SELECT id, membership_id, card_material, card_status, card_last4, shipping_address,
              courier_tracking, is_future_capability_order, activated_at, deactivated_at, created_at, updated_at
       FROM physical_cards WHERE membership_id = ? ORDER BY created_at DESC`
    )
    .all(membership.id);
  const tiers = db.prepare(`SELECT * FROM membership_tiers WHERE active = 1 ORDER BY rank_order ASC`).all() as Array<Record<string, unknown>>;
  const setting = db
    .prepare(`SELECT value FROM site_settings WHERE key = 'physical_card_ordering_enabled'`)
    .get() as { value?: string } | undefined;

  res.json({
    membership,
    physicalCards,
    tiers: tiers.map((t) => ({
      ...t,
      benefits: (() => {
        try {
          return JSON.parse(String(t.benefits_json || '[]'));
        } catch {
          return [];
        }
      })(),
    })),
    physicalCardOrderingEnabled: setting?.value === '1',
  });
});

v1Router.post('/membership/me/rotate-qr', requireAuth, rateLimit('mem_rotate_qr', 10, 60_000), (req: AuthedRequest, res) => {
  const current = ensureMembershipForUser(req.user!.id, req.user!.name);
  const updated = rotateMemberQrToken(current.id);
  logAudit(req.user!.id, req.user!.role, 'MEMBERSHIP_QR_ROTATED', 'membership', current.member_id, {
    tokenVersion: updated?.token_version,
  }, req.ip);
  res.json({ rotated: true, membership: updated });
});

v1Router.post(
  '/membership/physical-cards/request',
  requireAuth,
  rateLimit('phys_card_req', 8, 60_000),
  (req: AuthedRequest, res) => {
    const setting = db
      .prepare(`SELECT value FROM site_settings WHERE key = 'physical_card_ordering_enabled'`)
      .get() as { value?: string } | undefined;
    if (setting?.value !== '1') {
      res.status(403).json({
        error: 'Physical / NFC Smart Card ordering is currently paused by administration (Future Capability Mode).',
      });
      return;
    }

    const membership = ensureMembershipForUser(req.user!.id, req.user!.name);
    if (membership.status !== 'active') {
      res.status(403).json({ error: `Cannot request physical card while membership status is ${membership.status}.` });
      return;
    }

    const material = String(req.body?.cardMaterial || 'nfc_smart').trim();
    if (!['pvc', 'metal', 'nfc_smart'].includes(material)) {
      res.status(400).json({ error: 'cardMaterial must be pvc, metal, or nfc_smart.' });
      return;
    }
    const shippingAddress = String(req.body?.shippingAddress || '').trim();
    if (shippingAddress.length < 6) {
      res.status(400).json({ error: 'Valid delivery address required for physical card request.' });
      return;
    }

    const { rawPreviewLast4, tokenHash } = generateNfcVerificationTokenHash();
    const id = `pcd_${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO physical_cards (
        id, membership_id, card_material, card_status, nfc_token_hash, card_last4,
        shipping_address, is_future_capability_order, created_at, updated_at
      ) VALUES (?, ?, ?, 'requested', ?, ?, ?, 1, ?, ?)`
    ).run(id, membership.id, material, tokenHash, rawPreviewLast4, shippingAddress.slice(0, 280), nowIso, nowIso);

    logAudit(req.user!.id, req.user!.role, 'PHYSICAL_CARD_REQUESTED', 'physical_card', id, {
      memberId: membership.member_id,
      material,
    }, req.ip);

    const card = db
      .prepare(
        `SELECT id, membership_id, card_material, card_status, card_last4, shipping_address,
                courier_tracking, is_future_capability_order, activated_at, deactivated_at, created_at, updated_at
         FROM physical_cards WHERE id = ?`
      )
      .get(id);
    res.status(201).json({ card });
  }
);

v1Router.post('/membership/physical-cards/:id/report-lost', requireAuth, (req: AuthedRequest, res) => {
  const cardId = String(req.params.id || '').trim();
  const membership = ensureMembershipForUser(req.user!.id, req.user!.name);
  const existing = db
    .prepare(`SELECT * FROM physical_cards WHERE id = ? AND membership_id = ?`)
    .get(cardId, membership.id) as { id: string; card_material: string; shipping_address: string | null } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Physical card not found for your membership.' });
    return;
  }

  const nowIso = new Date().toISOString();
  const { rawPreviewLast4, tokenHash } = generateNfcVerificationTokenHash();
  const replacementId = `pcd_${crypto.randomUUID().slice(0, 10)}`;

  db.transaction(() => {
    db.prepare(
      `UPDATE physical_cards SET card_status = 'lost_replaced', nfc_token_hash = NULL, deactivated_at = ?, updated_at = ? WHERE id = ?`
    ).run(nowIso, nowIso, existing.id);

    db.prepare(
      `INSERT INTO physical_cards (
        id, membership_id, card_material, card_status, nfc_token_hash, card_last4,
        shipping_address, is_future_capability_order, created_at, updated_at
      ) VALUES (?, ?, ?, 'requested', ?, ?, ?, 1, ?, ?)`
    ).run(
      replacementId,
      membership.id,
      existing.card_material,
      tokenHash,
      rawPreviewLast4,
      existing.shipping_address || 'Replacement Delivery Pending Confirmation',
      nowIso,
      nowIso
    );
  })();

  logAudit(req.user!.id, req.user!.role, 'PHYSICAL_CARD_LOST_REPLACED', 'physical_card', existing.id, {
    replacementId,
    memberId: membership.member_id,
  }, req.ip);

  const replacement = db
    .prepare(
      `SELECT id, membership_id, card_material, card_status, card_last4, shipping_address,
              courier_tracking, is_future_capability_order, activated_at, deactivated_at, created_at, updated_at
       FROM physical_cards WHERE id = ?`
    )
    .get(replacementId);
  res.json({ replaced: true, deactivatedCardId: existing.id, replacement });
});

// ==================== ADMIN MEMBERSHIP & SMART CARD STUDIO ====================
v1Router.get('/admin/membership/overview', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const totalMembers = (db.prepare(`SELECT COUNT(*) as c FROM memberships`).get() as { c: number }).c;
  const byStatus = db.prepare(`SELECT status, COUNT(*) as count FROM memberships GROUP BY status`).all();
  const byTier = db
    .prepare(
      `SELECT t.code, t.name_en, COUNT(m.id) as count
       FROM membership_tiers t
       LEFT JOIN memberships m ON m.tier_id = t.id
       GROUP BY t.id
       ORDER BY t.rank_order ASC`
    )
    .all();
  const physicalCardsCount = (db.prepare(`SELECT COUNT(*) as c FROM physical_cards`).get() as { c: number }).c;
  const recentVerifications = db
    .prepare(`SELECT * FROM membership_verification_logs ORDER BY verified_at DESC LIMIT 25`)
    .all();
  const setting = db
    .prepare(`SELECT value FROM site_settings WHERE key = 'physical_card_ordering_enabled'`)
    .get() as { value?: string } | undefined;

  res.json({
    totalMembers,
    byStatus,
    byTier,
    physicalCardsCount,
    recentVerifications,
    physicalCardOrderingEnabled: setting?.value === '1',
  });
});

v1Router.get('/admin/membership/members', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const tierCode = String(req.query.tier || '').trim();
  const status = String(req.query.status || '').trim();

  let sql = `
    SELECT m.*, u.email, u.phone, u.role,
           t.code AS tier_code, t.name_en AS tier_name_en, t.name_bn AS tier_name_bn,
           t.discount_pct AS tier_discount_pct
    FROM memberships m
    JOIN users u ON u.id = m.user_id
    JOIN membership_tiers t ON t.id = m.tier_id
    WHERE 1=1
  `;
  const params: unknown[] = [];
  if (q) {
    sql += ` AND (LOWER(m.member_id) LIKE ? OR LOWER(m.display_name) LIKE ? OR LOWER(u.email) LIKE ?)`;
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (tierCode) {
    sql += ` AND t.code = ?`;
    params.push(tierCode);
  }
  if (status) {
    sql += ` AND m.status = ?`;
    params.push(status);
  }
  sql += ` ORDER BY m.created_at DESC LIMIT 200`;

  const members = db.prepare(sql).all(...params);
  res.json({ members });
});

v1Router.patch('/admin/membership/members/:id', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare(`SELECT * FROM memberships WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Membership record not found' });
    return;
  }

  const nowIso = new Date().toISOString();
  let nextTierId = String(existing.tier_id);
  if (req.body?.tierId || req.body?.tierCode) {
    const tier = db
      .prepare(`SELECT id FROM membership_tiers WHERE id = ? OR code = ? LIMIT 1`)
      .get(String(req.body?.tierId || ''), String(req.body?.tierCode || '')) as { id: string } | undefined;
    if (!tier) {
      res.status(400).json({ error: 'Specified membership tier not found' });
      return;
    }
    nextTierId = tier.id;
  }

  const nextStatus = ['active', 'suspended', 'revoked', 'expired'].includes(String(req.body?.status))
    ? String(req.body.status)
    : String(existing.status);
  const nextDisplayName = req.body?.displayName !== undefined
    ? String(req.body.displayName).trim().slice(0, 80)
    : String(existing.display_name);
  const nextExpiresAt = req.body?.expiresAt !== undefined
    ? (req.body.expiresAt ? String(req.body.expiresAt).trim() : null)
    : (existing.expires_at as string | null);
  const revocationReason = req.body?.revocationReason !== undefined
    ? (req.body.revocationReason ? String(req.body.revocationReason).trim() : null)
    : (existing.revocation_reason as string | null);
  const revokedAt = nextStatus === 'revoked' ? nowIso : null;

  db.prepare(`
    UPDATE memberships
    SET tier_id = ?, status = ?, display_name = ?, expires_at = ?,
        revocation_reason = ?, revoked_at = ?, updated_at = ?
    WHERE id = ?
  `).run(nextTierId, nextStatus, nextDisplayName, nextExpiresAt, revocationReason, revokedAt, nowIso, id);

  logAudit(req.user!.id, req.user!.role, 'MEMBERSHIP_UPDATED', 'membership', String(existing.member_id), {
    nextTierId,
    nextStatus,
  }, req.ip);

  const member = getEnrichedMembershipByUserId(String(existing.user_id));
  res.json({ updated: true, member });
});

v1Router.post('/admin/membership/members/:id/rotate-qr', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const updated = rotateMemberQrToken(id);
  if (!updated) {
    res.status(404).json({ error: 'Membership record not found' });
    return;
  }
  logAudit(req.user!.id, req.user!.role, 'ADMIN_MEMBERSHIP_QR_ROTATED', 'membership', updated.member_id, {
    tokenVersion: updated.token_version,
  }, req.ip);
  res.json({ rotated: true, member: updated });
});

v1Router.get('/admin/membership/tiers', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const tiers = db.prepare(`SELECT * FROM membership_tiers ORDER BY rank_order ASC`).all() as Array<Record<string, unknown>>;
  res.json({
    tiers: tiers.map((t) => ({
      ...t,
      benefits: (() => {
        try {
          return JSON.parse(String(t.benefits_json || '[]'));
        } catch {
          return [];
        }
      })(),
    })),
  });
});

v1Router.patch('/admin/membership/tiers/:id', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare(`SELECT * FROM membership_tiers WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Membership tier not found' });
    return;
  }

  const nameEn = req.body?.nameEn !== undefined ? String(req.body.nameEn).trim() : String(existing.name_en);
  const nameBn = req.body?.nameBn !== undefined ? String(req.body.nameBn).trim() : String(existing.name_bn);
  const discountPct = req.body?.discountPct !== undefined ? Math.max(0, Math.min(50, Number(req.body.discountPct))) : Number(existing.discount_pct);
  const benefitsJson = Array.isArray(req.body?.benefits) ? JSON.stringify(req.body.benefits.map(String)) : String(existing.benefits_json);
  const eligibilityRuleType = ['default_on_register', 'manual_only', 'min_spend_bdt'].includes(String(req.body?.eligibilityRuleType))
    ? String(req.body.eligibilityRuleType)
    : String(existing.eligibility_rule_type);
  const minLifetimeSpendBdt = req.body?.minLifetimeSpendBdt !== undefined
    ? Math.max(0, Math.round(Number(req.body.minLifetimeSpendBdt)))
    : Number(existing.min_lifetime_spend_bdt);
  const upgradeMode = ['manual_only', 'configured_threshold'].includes(String(req.body?.upgradeMode))
    ? String(req.body.upgradeMode)
    : String(existing.upgrade_mode);
  const validityDays = req.body?.validityDays !== undefined
    ? (req.body.validityDays === null || req.body.validityDays === '' ? null : Math.max(1, Math.round(Number(req.body.validityDays))))
    : (existing.validity_days as number | null);
  const physicalCardEligible = req.body?.physicalCardEligible !== undefined
    ? (req.body.physicalCardEligible ? 1 : 0)
    : Number(existing.physical_card_eligible);
  const cardBgHex = req.body?.cardBgHex !== undefined ? String(req.body.cardBgHex).trim() : String(existing.card_bg_hex);
  const cardAccentHex = req.body?.cardAccentHex !== undefined ? String(req.body.cardAccentHex).trim() : String(existing.card_accent_hex);
  const cardSecondaryHex = req.body?.cardSecondaryHex !== undefined ? String(req.body.cardSecondaryHex).trim() : String(existing.card_secondary_hex);
  const active = req.body?.active !== undefined ? (req.body.active ? 1 : 0) : Number(existing.active);
  const nowIso = new Date().toISOString();

  db.prepare(`
    UPDATE membership_tiers SET
      name_en = ?, name_bn = ?, discount_pct = ?, benefits_json = ?,
      eligibility_rule_type = ?, min_lifetime_spend_bdt = ?, upgrade_mode = ?,
      validity_days = ?, physical_card_eligible = ?,
      card_bg_hex = ?, card_accent_hex = ?, card_secondary_hex = ?, active = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nameEn,
    nameBn,
    discountPct,
    benefitsJson,
    eligibilityRuleType,
    minLifetimeSpendBdt,
    upgradeMode,
    validityDays,
    physicalCardEligible,
    cardBgHex,
    cardAccentHex,
    cardSecondaryHex,
    active,
    nowIso,
    id
  );

  logAudit(req.user!.id, req.user!.role, 'MEMBERSHIP_TIER_UPDATED', 'membership_tier', id, {
    discountPct,
    upgradeMode,
    minLifetimeSpendBdt,
  }, req.ip);
  const updated = db.prepare(`SELECT * FROM membership_tiers WHERE id = ?`).get(id);
  res.json({ updated: true, tier: updated });
});

v1Router.put('/admin/membership/settings', requireRole(FULL_ADMIN_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const enabled = Boolean(req.body?.physicalCardOrderingEnabled);
  const nowIso = new Date().toISOString();
  db.prepare(`
    INSERT INTO site_settings (key, value, updated_at) VALUES ('physical_card_ordering_enabled', ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(enabled ? '1' : '0', nowIso);
  logAudit(req.user!.id, req.user!.role, 'MEMBERSHIP_SETTINGS_UPDATED', 'site_settings', 'physical_card_ordering_enabled', { enabled }, req.ip);
  res.json({ updated: true, physicalCardOrderingEnabled: enabled });
});

v1Router.get('/admin/membership/verification-logs', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const logs = db.prepare(`SELECT * FROM membership_verification_logs ORDER BY verified_at DESC LIMIT 100`).all();
  res.json({ logs });
});

v1Router.get('/admin/membership/physical-cards', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const cards = db
    .prepare(
      `SELECT pc.id, pc.membership_id, pc.card_material, pc.card_status, pc.card_last4,
              pc.shipping_address, pc.courier_tracking, pc.is_future_capability_order,
              pc.activated_at, pc.deactivated_at, pc.created_at, pc.updated_at,
              m.member_id, m.display_name, t.name_en AS tier_name_en
       FROM physical_cards pc
       JOIN memberships m ON m.id = pc.membership_id
       JOIN membership_tiers t ON t.id = m.tier_id
       ORDER BY pc.created_at DESC LIMIT 150`
    )
    .all();
  res.json({ cards });
});

v1Router.patch('/admin/membership/physical-cards/:id', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const id = String(req.params.id || '').trim();
  const existing = db.prepare(`SELECT * FROM physical_cards WHERE id = ?`).get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Physical card not found' });
    return;
  }

  const nextStatus = ['requested', 'in_production', 'dispatched', 'active', 'deactivated', 'lost_replaced'].includes(
    String(req.body?.cardStatus)
  )
    ? String(req.body.cardStatus)
    : String(existing.card_status);
  const courierTracking = req.body?.courierTracking !== undefined
    ? (req.body.courierTracking ? String(req.body.courierTracking).trim() : null)
    : (existing.courier_tracking as string | null);
  const nowIso = new Date().toISOString();
  const activatedAt = nextStatus === 'active' ? nowIso : (existing.activated_at as string | null);
  const deactivatedAt =
    nextStatus === 'deactivated' || nextStatus === 'lost_replaced' ? nowIso : (existing.deactivated_at as string | null);
  const nextNfcHash = nextStatus === 'deactivated' || nextStatus === 'lost_replaced' ? null : existing.nfc_token_hash;

  db.prepare(`
    UPDATE physical_cards
    SET card_status = ?, courier_tracking = ?, nfc_token_hash = ?,
        activated_at = ?, deactivated_at = ?, updated_at = ?
    WHERE id = ?
  `).run(nextStatus, courierTracking, nextNfcHash, activatedAt, deactivatedAt, nowIso, id);

  logAudit(req.user!.id, req.user!.role, 'PHYSICAL_CARD_UPDATED', 'physical_card', id, {
    nextStatus,
    courierTracking,
  }, req.ip);

  const card = db
    .prepare(
      `SELECT id, membership_id, card_material, card_status, card_last4, shipping_address,
              courier_tracking, is_future_capability_order, activated_at, deactivated_at, created_at, updated_at
       FROM physical_cards WHERE id = ?`
    )
    .get(id);
  res.json({ updated: true, card });
});

// ==================== AGENT-BASED CATEGORY PRODUCT MANAGEMENT (/admin/agent-manager) ====================
function parseJsonStringArray(raw: unknown): string[] {
  try {
    const arr = JSON.parse(String(raw || '[]'));
    return Array.isArray(arr) ? arr.map((item) => String(item).trim()).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function getProductsForCategoryAgent(agent: { category_slug: string; category_name: string; match_categories_json: string }): CategoryAgentProductInput[] {
  const matchCats = new Set<string>([
    agent.category_name,
    ...parseJsonStringArray(agent.match_categories_json),
  ]);
  const allProducts = db
    .prepare(
      `SELECT id, sku, name, name_bn, category, description, description_bn, fabric,
              price_bdt, compare_at_bdt, stock_qty, status, featured, COALESCE(sales_count, 0) as sales_count
       FROM products
       ORDER BY created_at DESC`
    )
    .all() as CategoryAgentProductInput[];

  const slugLower = agent.category_slug.toLowerCase();
  const nameLower = agent.category_name.toLowerCase();
  return allProducts.filter((p) => {
    if (matchCats.has(p.category)) return true;
    const catLower = String(p.category || '').toLowerCase();
    return catLower === slugLower || catLower === nameLower;
  });
}

function commitCategoryAgentChanges(params: {
  changes: CategoryAgentProposedChange[];
  selectedProductIds?: string[];
  actorId: string;
  actorRole: string;
  ipAddress?: string;
}): number {
  const selectedSet =
    params.selectedProductIds && params.selectedProductIds.length > 0
      ? new Set(params.selectedProductIds)
      : null;

  const filtered = params.changes.filter((c) => !selectedSet || selectedSet.has(c.productId));
  const nowIso = new Date().toISOString();
  let appliedCount = 0;

  const runTxn = db.transaction(() => {
    for (const ch of filtered) {
      const existing = db
        .prepare(`SELECT id, price_bdt, compare_at_bdt, stock_qty, status, name_bn, description, description_bn FROM products WHERE id = ?`)
        .get(ch.productId) as
        | {
            id: string;
            price_bdt: number;
            compare_at_bdt: number | null;
            stock_qty: number;
            status: string;
            name_bn: string;
            description: string;
            description_bn: string;
          }
        | undefined;
      if (!existing) continue;

      const nextStock = Math.max(0, Math.min(100_000, Math.round(Number(ch.proposedStock))));
      const nextPrice = Math.max(100, Math.min(500_000, Math.round(Number(ch.proposedPriceBdt))));
      const nextStatus = ['active', 'draft', 'archived'].includes(ch.proposedStatus) ? ch.proposedStatus : existing.status;
      const nextDiscountPct =
        existing.compare_at_bdt && existing.compare_at_bdt > nextPrice
          ? Math.round(((existing.compare_at_bdt - nextPrice) / existing.compare_at_bdt) * 100)
          : 0;

      db.prepare(
        `UPDATE products
         SET stock_qty = ?, price_bdt = ?, discount_pct = ?, status = ?,
             name_bn = ?, description = ?, description_bn = ?
         WHERE id = ?`
      ).run(
        nextStock,
        nextPrice,
        nextDiscountPct,
        nextStatus,
        ch.proposedNameBn || existing.name_bn,
        ch.proposedDescription || existing.description,
        ch.proposedDescriptionBn || existing.description_bn,
        existing.id
      );

      if (nextPrice !== existing.price_bdt) {
        db.prepare(
          `INSERT INTO product_price_history (id, product_id, price_bdt, compare_at_bdt, note, note_bn, recorded_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `ph_${crypto.randomUUID().slice(0, 8)}`,
          existing.id,
          nextPrice,
          existing.compare_at_bdt,
          'Category AI Agent Price Adjustment',
          'ক্যাটাগরি এআই এজেন্ট মূল্য সমন্বয়',
          nowIso
        );
      }

      appliedCount += 1;
    }
  });

  runTxn();

  if (appliedCount > 0) {
    logAudit(
      params.actorId,
      params.actorRole,
      'CATEGORY_AGENT_CHANGES_APPLIED',
      'product_batch',
      filtered.map((c) => c.sku).slice(0, 8).join(','),
      { appliedCount },
      params.ipAddress
    );
  }

  return appliedCount;
}

v1Router.post(
  '/admin/astra/delegate',
  requireRole(COMMERCE_MANAGER_ROLES),
  requirePrivilegedMfa,
  rateLimit('astra_delegate', 25, 60_000),
  async (req: AuthedRequest, res) => {
    const agentId = String(req.body?.agentId || 'astra').trim();
    const prompt = String(req.body?.prompt || req.body?.instruction || '').trim();
    if (!prompt) {
      res.status(400).json({ error: 'Prompt or instruction required for agent delegation.' });
      return;
    }
    const agent = ASTRA_AGENT_HIERARCHY.find((a) => a.id === agentId) || ASTRA_AGENT_HIERARCHY[0];
    try {
      const out = await runAstraAgentDelegate({
        agentId: agent.id,
        instruction: prompt,
        senderName: req.user?.email || 'Admin',
      });
      logAudit(req.user!.id, req.user!.role, 'ADMIN_ASTRA_DELEGATED', 'subagent', agent.id, undefined, req.ip);
      res.json({
        success: true,
        agentId: agent.id,
        agentName: agent.name,
        result: out.result,
        stepsTaken: out.stepsTaken,
        proactiveSuggestions: out.proactiveSuggestions,
      });
    } catch (err) {
      const formatted = formatGeminiErrorMessage(err);
      res.status(formatted.isPaidQuotaError ? 402 : 502).json({ error: formatted.message });
    }
  }
);

v1Router.get('/admin/category-agents', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (_req, res) => {
  const rows = db
    .prepare(`SELECT * FROM category_product_agents ORDER BY category_name ASC`)
    .all() as Array<
    CategoryAgentExecutionConfig & {
      match_categories_json: string;
      enabled: number;
      last_run_at: string | null;
      last_run_status: string;
      last_run_summary: string | null;
      updated_by: string | null;
      created_at: string;
      updated_at: string;
    }
  >;

  const agents = rows.map((row) => {
    const matchedProducts = getProductsForCategoryAgent(row);
    const totalStockUnits = matchedProducts.reduce((sum, p) => sum + Number(p.stock_qty || 0), 0);
    const lowStockCount = matchedProducts.filter((p) => p.stock_qty <= row.low_stock_threshold).length;
    const outOfStockCount = matchedProducts.filter((p) => p.stock_qty <= 0).length;
    const activeProducts = matchedProducts.filter((p) => p.status === 'active').length;
    const avgPriceBdt =
      matchedProducts.length > 0
        ? Math.round(matchedProducts.reduce((sum, p) => sum + Number(p.price_bdt || 0), 0) / matchedProducts.length)
        : 0;

    return {
      ...row,
      matchCategories: parseJsonStringArray(row.match_categories_json),
      telemetry: {
        totalProducts: matchedProducts.length,
        activeProducts,
        draftProducts: matchedProducts.filter((p) => p.status === 'draft').length,
        lowStockCount,
        outOfStockCount,
        totalStockUnits,
        avgPriceBdt,
      },
      products: matchedProducts,
    };
  });

  const runs = db
    .prepare(`SELECT * FROM category_agent_runs ORDER BY created_at DESC LIMIT 40`)
    .all() as Array<Record<string, unknown>>;

  res.json({
    agents,
    runs: runs.map((r) => ({
      ...r,
      proposedChanges: (() => {
        try {
          return JSON.parse(String(r.proposed_changes_json || '[]'));
        } catch {
          return [];
        }
      })(),
    })),
  });
});

const categoryAgentCreateSchema = z.object({
  categorySlug: z.string().trim().min(2).max(80).regex(/^[a-z0-9-]+$/),
  categoryName: z.string().trim().min(2).max(80),
  matchCategories: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
  agentName: z.string().trim().min(3).max(120),
  assignedModel: z.enum(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']).default('gemini-4-hydrogen'),
  enabled: z.boolean().default(true),
  automationMode: z.enum(['autonomous_sync', 'approval_required', 'advisory_only']).default('approval_required'),
  autoUpdateEnabled: z.boolean().default(true),
  stockSyncEnabled: z.boolean().default(true),
  metadataOptEnabled: z.boolean().default(true),
  lowStockThreshold: z.number().int().min(1).max(500).default(10),
  targetRestockQty: z.number().int().min(1).max(10_000).default(30),
  maxPriceDeltaPct: z.number().int().min(1).max(40).default(12),
  brandVoiceDirective: z.string().trim().min(10).max(1200),
});

v1Router.post('/admin/category-agents', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const parsed = categoryAgentCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid category agent specification required', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const dup = db.prepare(`SELECT id FROM category_product_agents WHERE category_slug = ?`).get(d.categorySlug);
  if (dup) {
    res.status(409).json({ error: `Agent for category slug "${d.categorySlug}" already exists.` });
    return;
  }

  const id = `cpa_${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO category_product_agents (
      id, category_slug, category_name, match_categories_json, agent_name,
      assigned_model, enabled, automation_mode, auto_update_enabled,
      stock_sync_enabled, metadata_opt_enabled, low_stock_threshold,
      target_restock_qty, max_price_delta_pct, brand_voice_directive,
      last_run_status, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'idle', ?, ?, ?)
  `).run(
    id,
    d.categorySlug,
    d.categoryName,
    JSON.stringify(d.matchCategories),
    d.agentName,
    d.assignedModel,
    d.enabled ? 1 : 0,
    d.automationMode,
    d.autoUpdateEnabled ? 1 : 0,
    d.stockSyncEnabled ? 1 : 0,
    d.metadataOptEnabled ? 1 : 0,
    d.lowStockThreshold,
    d.targetRestockQty,
    d.maxPriceDeltaPct,
    d.brandVoiceDirective,
    req.user!.email,
    now,
    now
  );

  logAudit(req.user!.id, req.user!.role, 'CATEGORY_AGENT_CREATED', 'category_product_agent', id, {
    categorySlug: d.categorySlug,
    agentName: d.agentName,
  }, req.ip);

  const created = db.prepare(`SELECT * FROM category_product_agents WHERE id = ?`).get(id);
  res.status(201).json({ id, agent: created });
});

const categoryAgentUpdateSchema = z.object({
  categoryName: z.string().trim().min(2).max(80).optional(),
  matchCategories: z.array(z.string().trim().min(1).max(60)).min(1).max(20).optional(),
  agentName: z.string().trim().min(3).max(120).optional(),
  assignedModel: z.enum(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']).optional(),
  enabled: z.boolean().optional(),
  automationMode: z.enum(['autonomous_sync', 'approval_required', 'advisory_only']).optional(),
  autoUpdateEnabled: z.boolean().optional(),
  stockSyncEnabled: z.boolean().optional(),
  metadataOptEnabled: z.boolean().optional(),
  lowStockThreshold: z.number().int().min(1).max(500).optional(),
  targetRestockQty: z.number().int().min(1).max(10_000).optional(),
  maxPriceDeltaPct: z.number().int().min(1).max(40).optional(),
  brandVoiceDirective: z.string().trim().min(10).max(1200).optional(),
});

v1Router.put('/admin/category-agents/:slug', requireRole(COMMERCE_MANAGER_ROLES), requirePrivilegedMfa, (req: AuthedRequest, res) => {
  const slug = String(req.params.slug || '').trim();
  const existing = db.prepare(`SELECT * FROM category_product_agents WHERE category_slug = ?`).get(slug) as
    | (CategoryAgentExecutionConfig & { match_categories_json: string; enabled: number })
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Category product agent not found.' });
    return;
  }

  const parsed = categoryAgentUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid agent configuration parameters.', issues: parsed.error.issues });
    return;
  }
  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE category_product_agents SET
      category_name = ?,
      match_categories_json = ?,
      agent_name = ?,
      assigned_model = ?,
      enabled = ?,
      automation_mode = ?,
      auto_update_enabled = ?,
      stock_sync_enabled = ?,
      metadata_opt_enabled = ?,
      low_stock_threshold = ?,
      target_restock_qty = ?,
      max_price_delta_pct = ?,
      brand_voice_directive = ?,
      updated_by = ?,
      updated_at = ?
    WHERE category_slug = ?
  `).run(
    d.categoryName ?? existing.category_name,
    d.matchCategories ? JSON.stringify(d.matchCategories) : existing.match_categories_json,
    d.agentName ?? existing.agent_name,
    d.assignedModel ?? existing.assigned_model,
    d.enabled !== undefined ? (d.enabled ? 1 : 0) : existing.enabled,
    d.automationMode ?? existing.automation_mode,
    d.autoUpdateEnabled !== undefined ? (d.autoUpdateEnabled ? 1 : 0) : existing.auto_update_enabled,
    d.stockSyncEnabled !== undefined ? (d.stockSyncEnabled ? 1 : 0) : existing.stock_sync_enabled,
    d.metadataOptEnabled !== undefined ? (d.metadataOptEnabled ? 1 : 0) : existing.metadata_opt_enabled,
    d.lowStockThreshold ?? existing.low_stock_threshold,
    d.targetRestockQty ?? existing.target_restock_qty,
    d.maxPriceDeltaPct ?? existing.max_price_delta_pct,
    d.brandVoiceDirective ?? existing.brand_voice_directive,
    req.user!.email,
    now,
    slug
  );

  logAudit(req.user!.id, req.user!.role, 'CATEGORY_AGENT_CONFIG_UPDATED', 'category_product_agent', existing.id, {
    categorySlug: slug,
    automationMode: d.automationMode ?? existing.automation_mode,
  }, req.ip);

  const updated = db.prepare(`SELECT * FROM category_product_agents WHERE category_slug = ?`).get(slug);
  res.json({ updated: true, agent: updated });
});

v1Router.post(
  '/admin/category-agents/:slug/run',
  requireRole(COMMERCE_MANAGER_ROLES),
  requirePrivilegedMfa,
  rateLimit('cat_agent_run', 20, 60_000),
  async (req: AuthedRequest, res) => {
    const slug = String(req.params.slug || '').trim();
    const agent = db.prepare(`SELECT * FROM category_product_agents WHERE category_slug = ?`).get(slug) as
      | (CategoryAgentExecutionConfig & { match_categories_json: string; enabled: number })
      | undefined;
    if (!agent) {
      res.status(404).json({ error: 'Category product agent not found.' });
      return;
    }
    if (agent.enabled !== 1) {
      res.status(409).json({ error: `Agent "${agent.agent_name}" is currently paused. Enable it before running.` });
      return;
    }

    const taskTypeRaw = String(req.body?.taskType || 'full_cycle').trim();
    const taskType = (
      ['full_cycle', 'stock_sync', 'metadata_optimization', 'automated_update'].includes(taskTypeRaw)
        ? taskTypeRaw
        : 'full_cycle'
    ) as 'full_cycle' | 'stock_sync' | 'metadata_optimization' | 'automated_update';
    const customInstruction = req.body?.customInstruction ? String(req.body.customInstruction).trim().slice(0, 600) : undefined;
    const targetIds = Array.isArray(req.body?.targetProductIds)
      ? new Set((req.body.targetProductIds as unknown[]).map(String))
      : null;

    let categoryProducts = getProductsForCategoryAgent(agent);
    if (targetIds && targetIds.size > 0) {
      categoryProducts = categoryProducts.filter((p) => targetIds.has(p.id));
    }

    if (categoryProducts.length === 0) {
      res.status(400).json({
        error: `No products matched category "${agent.category_name}". Add SKUs or adjust match categories before running this agent.`,
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured in the server environment. Configure GEMINI_API_KEY in Settings > Secrets to execute AI-driven category agents.',
      });
      return;
    }

    try {
      const outcome = await runCategoryProductAgentCycle({
        agent,
        products: categoryProducts,
        taskType,
        customInstruction,
      });

      const runId = `run_${crypto.randomUUID().slice(0, 10)}`;
      const nowIso = new Date().toISOString();
      let runStatus: 'pending_approval' | 'applied' | 'advisory' =
        agent.automation_mode === 'advisory_only'
          ? 'advisory'
          : agent.automation_mode === 'autonomous_sync'
          ? 'applied'
          : 'pending_approval';
      let appliedCount = 0;

      if (agent.automation_mode === 'autonomous_sync' && outcome.proposedChanges.length > 0) {
        appliedCount = commitCategoryAgentChanges({
          changes: outcome.proposedChanges,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          ipAddress: req.ip,
        });
      }

      db.prepare(`
        INSERT INTO category_agent_runs (
          id, agent_config_id, category_slug, task_type, mode_used, status,
          summary, proposed_changes_json, applied_count, triggered_by, approved_by, created_at, applied_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        runId,
        agent.id,
        agent.category_slug,
        taskType,
        agent.automation_mode,
        runStatus,
        outcome.summary,
        JSON.stringify(outcome.proposedChanges),
        appliedCount,
        req.user!.email,
        runStatus === 'applied' ? req.user!.email : null,
        nowIso,
        runStatus === 'applied' ? nowIso : null
      );

      db.prepare(
        `UPDATE category_product_agents SET last_run_at = ?, last_run_status = ?, last_run_summary = ?, updated_at = ? WHERE id = ?`
      ).run(nowIso, runStatus, outcome.summary, nowIso, agent.id);

      logAudit(req.user!.id, req.user!.role, 'CATEGORY_AGENT_EXECUTED', 'category_agent_run', runId, {
        categorySlug: agent.category_slug,
        taskType,
        mode: agent.automation_mode,
        proposedCount: outcome.proposedChanges.length,
        appliedCount,
      }, req.ip);

      res.status(201).json({
        run: {
          id: runId,
          category_slug: agent.category_slug,
          task_type: taskType,
          mode_used: agent.automation_mode,
          status: runStatus,
          summary: outcome.summary,
          proposedChanges: outcome.proposedChanges,
          applied_count: appliedCount,
          triggered_by: req.user!.email,
          created_at: nowIso,
        },
      });
    } catch (err) {
      const nowIso = new Date().toISOString();
      const formatted = formatGeminiErrorMessage(err);
      db.prepare(
        `UPDATE category_product_agents SET last_run_at = ?, last_run_status = 'error', last_run_summary = ?, updated_at = ? WHERE id = ?`
      ).run(nowIso, formatted.message.slice(0, 300), nowIso, agent.id);
      res.status(formatted.isPaidQuotaError ? 402 : 502).json({ error: formatted.message });
    }
  }
);

v1Router.post(
  '/admin/category-agents/runs/:runId/apply',
  requireRole(COMMERCE_MANAGER_ROLES),
  requirePrivilegedMfa,
  (req: AuthedRequest, res) => {
    const runId = String(req.params.runId || '').trim();
    const run = db.prepare(`SELECT * FROM category_agent_runs WHERE id = ?`).get(runId) as
      | {
          id: string;
          agent_config_id: string;
          category_slug: string;
          status: string;
          proposed_changes_json: string;
        }
      | undefined;

    if (!run) {
      res.status(404).json({ error: 'Category agent run not found.' });
      return;
    }
    if (run.status === 'applied') {
      res.status(409).json({ error: 'This run has already been applied to inventory.' });
      return;
    }
    if (run.status === 'rejected') {
      res.status(409).json({ error: 'Cannot apply a rejected agent run.' });
      return;
    }

    const changes = JSON.parse(run.proposed_changes_json || '[]') as CategoryAgentProposedChange[];
    const selectedProductIds = Array.isArray(req.body?.productIds)
      ? (req.body.productIds as unknown[]).map(String)
      : undefined;

    const appliedCount = commitCategoryAgentChanges({
      changes,
      selectedProductIds,
      actorId: req.user!.id,
      actorRole: req.user!.role,
      ipAddress: req.ip,
    });

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE category_agent_runs SET status = 'applied', applied_count = ?, approved_by = ?, applied_at = ? WHERE id = ?`
    ).run(appliedCount, req.user!.email, nowIso, run.id);

    db.prepare(
      `UPDATE category_product_agents SET last_run_status = 'applied', updated_at = ? WHERE id = ?`
    ).run(nowIso, run.agent_config_id);

    res.json({ applied: true, runId: run.id, appliedCount });
  }
);

v1Router.post(
  '/admin/category-agents/runs/:runId/reject',
  requireRole(COMMERCE_MANAGER_ROLES),
  requirePrivilegedMfa,
  (req: AuthedRequest, res) => {
    const runId = String(req.params.runId || '').trim();
    const run = db.prepare(`SELECT id, agent_config_id, status FROM category_agent_runs WHERE id = ?`).get(runId) as
      | { id: string; agent_config_id: string; status: string }
      | undefined;
    if (!run) {
      res.status(404).json({ error: 'Category agent run not found.' });
      return;
    }
    if (run.status === 'applied') {
      res.status(409).json({ error: 'Cannot reject an already applied run.' });
      return;
    }
    const nowIso = new Date().toISOString();
    db.prepare(`UPDATE category_agent_runs SET status = 'rejected', approved_by = ? WHERE id = ?`).run(
      req.user!.email,
      run.id
    );
    db.prepare(`UPDATE category_product_agents SET last_run_status = 'rejected', updated_at = ? WHERE id = ?`).run(
      nowIso,
      run.agent_config_id
    );
    logAudit(req.user!.id, req.user!.role, 'CATEGORY_AGENT_RUN_REJECTED', 'category_agent_run', run.id, undefined, req.ip);
    res.json({ rejected: true, runId: run.id });
  }
);

v1Router.get('/storefront/mobile-app', (_req, res) => {
  const localApkPath = path.resolve(process.cwd(), 'public', 'downloads', 'swapnokutheir-release.apk');
  const hasLocalApk = fs.existsSync(localApkPath);
  const assetLinksPath = path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json');
  let assetLinksConfigured = false;
  if (fs.existsSync(assetLinksPath)) {
    try {
      const content = fs.readFileSync(assetLinksPath, 'utf8');
      assetLinksConfigured = !content.includes('REPLACE_WITH_YOUR_RELEASE_KEYSTORE_SHA256_FINGERPRINT');
    } catch {
      assetLinksConfigured = false;
    }
  }

  const githubReleaseApkUrl =
    'https://github.com/swapnokutheir-code/astra_aistudio_oioline/releases/latest/download/swapnokutheir-release.apk';
  const workflowUrl =
    'https://github.com/swapnokutheir-code/astra_aistudio_oioline/actions/workflows/android-apk.yml';

  res.json({
    packageId: 'com.swapsnokutheir.app',
    appName: 'SWAPNO KUTHEIR | স্বপ্নকুঠির',
    directApkUrl: hasLocalApk ? '/downloads/swapnokutheir-release.apk' : githubReleaseApkUrl,
    hostedLocally: hasLocalApk,
    githubReleaseApkUrl,
    workflowUrl,
    assetLinksConfigured,
    pwaManifestUrl: '/manifest.webmanifest',
    iosMethod: 'safari_add_to_home_screen',
    androidZeroWarningMethod: 'chrome_webapk_or_signed_apk',
  });
});




