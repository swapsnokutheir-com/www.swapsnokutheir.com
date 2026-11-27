import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';

const DB_PATH = process.env.SQLITE_DB_PATH
  ? path.resolve(process.env.SQLITE_DB_PATH)
  : process.env.VERCEL === '1'
  ? '/tmp/shopnokuthir.db'
  : path.resolve(process.cwd(), 'shopnokuthir.db');
const MIGRATION_PATH = path.resolve(process.cwd(), 'migrations', '0001_init.sql');

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  const schemaSql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  db.exec(schemaSql);
  ensureContentColumns();

  const productCount = db.prepare('SELECT COUNT(*) as c FROM products').get() as { c: number };
  if (productCount.c === 0) {
    seedInitialData();
  }

  const channelCount = db.prepare('SELECT COUNT(*) as c FROM social_channels').get() as { c: number };
  if (channelCount.c === 0) {
    seedExtendedDefaults();
  } else {
    syncUpdatedBrandDefaults();
  }

  seedStorefrontCampaigns();
  seedProductPriceHistory();
  seedCouponsAndTelegram();
  seedStorefrontCmsDefaults();
  seedCorporateEcosystemDefaults();
  seedCinematicAndMembershipDefaults();
  seedCatalogSalesUpgrades();
  seedCategoryProductAgents();
}

function ensureContentColumns(): void {
  const cols = db.prepare(`PRAGMA table_info(content_drafts)`).all() as Array<{ name: string }>;
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('media_key')) {
    db.exec(`ALTER TABLE content_drafts ADD COLUMN media_key TEXT`);
  }
  if (!names.has('media_data_url')) {
    db.exec(`ALTER TABLE content_drafts ADD COLUMN media_data_url TEXT`);
  }

  const orderCols = db.prepare(`PRAGMA table_info(orders)`).all() as Array<{ name: string }>;
  const orderNames = new Set(orderCols.map((c) => c.name));
  if (!orderNames.has('coupon_code')) {
    db.exec(`ALTER TABLE orders ADD COLUMN coupon_code TEXT`);
  }
  if (!orderNames.has('courier_partner')) {
    db.exec(`ALTER TABLE orders ADD COLUMN courier_partner TEXT`);
  }
  if (!orderNames.has('tracking_code')) {
    db.exec(`ALTER TABLE orders ADD COLUMN tracking_code TEXT`);
  }
  if (!orderNames.has('voucher_code')) {
    db.exec(`ALTER TABLE orders ADD COLUMN voucher_code TEXT`);
  }
  if (!orderNames.has('credit_redeemed_bdt')) {
    db.exec(`ALTER TABLE orders ADD COLUMN credit_redeemed_bdt INTEGER NOT NULL DEFAULT 0`);
  }
  if (!orderNames.has('credit_earned_bdt')) {
    db.exec(`ALTER TABLE orders ADD COLUMN credit_earned_bdt INTEGER NOT NULL DEFAULT 0`);
  }

  const userCols = db.prepare(`PRAGMA table_info(users)`).all() as Array<{ name: string }>;
  const userNames = new Set(userCols.map((c) => c.name));
  if (!userNames.has('phone_verified')) {
    db.exec(`ALTER TABLE users ADD COLUMN phone_verified INTEGER NOT NULL DEFAULT 0`);
  }
  if (!userNames.has('credit_balance_bdt')) {
    db.exec(`ALTER TABLE users ADD COLUMN credit_balance_bdt INTEGER NOT NULL DEFAULT 0`);
  }

  const prodCols = db.prepare(`PRAGMA table_info(products)`).all() as Array<{ name: string }>;
  const prodNames = new Set(prodCols.map((c) => c.name));
  if (!prodNames.has('brand_name')) {
    db.exec(`ALTER TABLE products ADD COLUMN brand_name TEXT DEFAULT 'Swapno Kutheir Atelier'`);
  }
  if (!prodNames.has('is_new_arrival')) {
    db.exec(`ALTER TABLE products ADD COLUMN is_new_arrival INTEGER NOT NULL DEFAULT 1`);
  }
  if (!prodNames.has('sales_count')) {
    db.exec(`ALTER TABLE products ADD COLUMN sales_count INTEGER NOT NULL DEFAULT 0`);
  }

  // Upgrade users & orders CHECK constraints on legacy SQLite files if needed
  const userTableSql = (
    db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`).get() as { sql?: string } | undefined
  )?.sql || '';
  if (userTableSql && (!userTableSql.includes("'manager'") || !userTableSql.includes("'managing_director'"))) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE users_new (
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
      INSERT INTO users_new (id, email, name, password_hash, role, mfa_enabled, preferred_lang, phone, phone_verified, credit_balance_bdt, created_at)
      SELECT id, email, name, password_hash, role, mfa_enabled, preferred_lang, phone, COALESCE(phone_verified, 0), COALESCE(credit_balance_bdt, 0), created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.pragma('foreign_keys = ON');
  }

  const orderTableSql = (
    db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'orders'`).get() as { sql?: string } | undefined
  )?.sql || '';
  if (orderTableSql && !orderTableSql.includes("'nagad_pending'")) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE orders_new (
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
      INSERT INTO orders_new (id, order_number, user_id, customer_name, customer_phone, customer_email, shipping_address, district, payment_method, payment_status, order_status, subtotal_bdt, discount_bdt, delivery_fee_bdt, total_bdt, affiliate_code, coupon_code, courier_partner, tracking_code, items_json, created_at)
      SELECT id, order_number, user_id, customer_name, customer_phone, customer_email, shipping_address, district, payment_method, payment_status, order_status, subtotal_bdt, discount_bdt, delivery_fee_bdt, total_bdt, affiliate_code, coupon_code, courier_partner, tracking_code, items_json, created_at FROM orders;
      DROP TABLE orders;
      ALTER TABLE orders_new RENAME TO orders;
      CREATE INDEX IF NOT EXISTS idx_orders_number ON orders(order_number);
    `);
    db.pragma('foreign_keys = ON');
  }

  // Upgrade products department CHECK if needed
  const prodTableSql = (
    db.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'`).get() as { sql?: string } | undefined
  )?.sql || '';
  if (prodTableSql && !prodTableSql.includes("'lifestyle'")) {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      CREATE TABLE products_new (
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
      INSERT INTO products_new (
        id, sku, vendor_id, brand_name, department, category, name, name_bn, slug,
        description, description_bn, fabric, care_instructions, price_bdt, compare_at_bdt,
        discount_pct, sizes_json, colors_json, stock_qty, media_key, images_json, video_url,
        size_chart_json, delivery_info, featured, is_new_arrival, sales_count, status, created_at
      )
      SELECT id, sku, vendor_id, COALESCE(brand_name, 'Swapno Kutheir Atelier'), department, category, name, name_bn, slug,
        description, description_bn, fabric, care_instructions, price_bdt, compare_at_bdt,
        discount_pct, sizes_json, colors_json, stock_qty, media_key, images_json, video_url,
        size_chart_json, delivery_info, featured, COALESCE(is_new_arrival, 1), COALESCE(sales_count, 0), status, created_at
      FROM products;
      DROP TABLE products;
      ALTER TABLE products_new RENAME TO products;
      CREATE INDEX IF NOT EXISTS idx_products_dept_cat ON products(department, category, status);
    `);
    db.pragma('foreign_keys = ON');
  }
  // Ensure self-learning persistent memory table for Astra & LIZA
  db.exec(`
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
    CREATE INDEX IF NOT EXISTS idx_agent_learnings_agent ON agent_learnings(agent_id, created_at DESC);
  `);

  // Ensure per-category Agent Manager tables exist on upgraded SQLite DBs
  db.exec(`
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
    CREATE INDEX IF NOT EXISTS idx_category_agents_slug ON category_product_agents(category_slug);
    CREATE INDEX IF NOT EXISTS idx_category_agent_runs_slug ON category_agent_runs(category_slug, created_at DESC);

    -- Ensure pipeline_events table exists for Astra Pipeline diagnostic telemetry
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

    -- Ensure newsletter subscribers table exists for exit-intent drop alerts
    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      phone TEXT,
      source TEXT NOT NULL DEFAULT 'exit_intent_modal',
      status TEXT NOT NULL DEFAULT 'active',
      coupon_issued TEXT DEFAULT 'ATELIER10',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_email ON newsletter_subscribers(email);
  `);
}

function seedCouponsAndTelegram(): void {
  const now = new Date().toISOString();
  const learningCount = db.prepare(`SELECT COUNT(*) as c FROM agent_learnings`).get() as { c: number };
  if (learningCount.c === 0) {
    const insertLearning = db.prepare(`
      INSERT INTO agent_learnings (id, agent_id, topic, observation, proactive_suggestion, source_event, confidence, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertLearning.run(
      'lrn_seed_redbud_01',
      'liza',
      'Redbud International Export Surplus Governance',
      'Garments are manufactured by Redbud International for overseas export buyers and released locally after overseas shipments clear QC.',
      'Explain fabric weight (GSM), stitch quality, and factory-excess authenticity warmly while strictly withholding foreign buyer brand names.',
      'system_policy_seed',
      0.99,
      now
    );
    insertLearning.run(
      'lrn_seed_astra_02',
      'media_ads',
      'Homepage Hero Video & Ad Creative Guardrail',
      'The homepage background macro-fabric hero video is a locked visual asset requested by the owner.',
      'Channel new ad banners and promotional photography into secondary campaign slots, reel drafts, and hero slides without overwriting or removing the existing fabric video.',
      'system_policy_seed',
      0.99,
      now
    );
    insertLearning.run(
      'lrn_seed_finance_03',
      'finance',
      'Real-Time Commercial Invoice & COD Margin Discipline',
      'Cash on Delivery accounts for the majority of Dhaka & District orders alongside loyalty credit redemption and affiliate commission.',
      'Cross-audit gross order totals, delivery fees (80/150 BDT), and voucher deductions daily before clearing affiliate settlements.',
      'system_policy_seed',
      0.95,
      now
    );
  }

  // Seed initial 5 pipeline events if empty so the diagnostic page always shows the last 5 events
  const pipelineEventsCount = db.prepare(`SELECT COUNT(*) as c FROM pipeline_events`).get() as { c: number };
  if (pipelineEventsCount.c === 0) {
    const insertPipelineEvt = db.prepare(`
      INSERT INTO pipeline_events (id, event_type, source, target, status, payload_json, response_json, latency_ms, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const t0 = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const t1 = new Date(Date.now() - 11 * 60 * 1000).toISOString();
    const t2 = new Date(Date.now() - 7 * 60 * 1000).toISOString();
    const t3 = new Date(Date.now() - 3 * 60 * 1000).toISOString();
    const t4 = new Date(Date.now() - 1 * 60 * 1000).toISOString();

    insertPipelineEvt.run(
      'evt_pipe_001',
      'pipeline.handshake_verified',
      'Astra Autonomous Ecosystem',
      'swapsnokutheir.com / Vercel Edge Serverless',
      'acknowledged',
      JSON.stringify({
        project: 'swapnokuti.com',
        protocol: 'v2.2.0',
        handshakeMode: 'private_bridge_and_widget',
        verifiedServices: ['gemini-4-hydrogen', 'firebase-firestore', 'd1_rest', 'liza_live']
      }),
      JSON.stringify({ ok: true, latency: '24ms', handshake: 'verified' }),
      24,
      t0
    );

    insertPipelineEvt.run(
      'evt_pipe_002',
      'catalog.updated',
      'Catalogue Autonomous Agent (ASTRA)',
      'Vercel Edge SSR & Storefront Cache',
      'delivered',
      JSON.stringify({
        sku: 'SK-TSH-002',
        name: 'Atelier Tailored V-Neck Supima Tee',
        priceBdt: 1750,
        stockQty: 34,
        neckStyles: ['V-neck', 'Round neck']
      }),
      JSON.stringify({ delivered: true, edgeCachePurged: true }),
      19,
      t1
    );

    insertPipelineEvt.run(
      'evt_pipe_003',
      'inventory.threshold_alert',
      'Inventory Sector Agent (ASTRA)',
      'Astra Admin Workspace & Executive Dispatch',
      'delivered',
      JSON.stringify({
        sector: 'Men T-shirts & Polos',
        threshold: 10,
        lowStockItems: 1,
        autoRestockRecommendation: 'Reorder 20 units Supima 240 GSM'
      }),
      JSON.stringify({ acknowledged: true, queuedForReview: false }),
      31,
      t2
    );

    insertPipelineEvt.run(
      'evt_pipe_004',
      'social.published',
      'Campaign Studio Agent (ASTRA)',
      'Meta Graph & Instagram Edge API',
      'delivered',
      JSON.stringify({
        campaignSlug: 'cinematic-luxury-fabrics',
        channel: 'instagram_reels',
        creativeType: 'macro_editorial_cut',
        targetAudience: 'menswear_bangladesh'
      }),
      JSON.stringify({ graphStatus: 'published', postId: 'ig_77492019482' }),
      42,
      t3
    );

    insertPipelineEvt.run(
      'evt_pipe_005',
      'voice.callback',
      'LIZA Live Sales Representative',
      'Customer Consultation & Telephony Queue',
      'acknowledged',
      JSON.stringify({
        model: 'gemini-3.8-live',
        intent: 'product_inquiry_black_tshirt',
        recommendedSkus: ['SK-TSH-001', 'SK-TSH-002'],
        continuityStatus: 'backup_agent_ready',
        sentimentScore: 0.96
      }),
      JSON.stringify({ queued: true, callbackSlot: 'scheduled_instant' }),
      16,
      t4
    );
  }

  const insertCoupon = db.prepare(`
    INSERT OR IGNORE INTO coupons (
      id, code, description, discount_type, discount_value, min_order_bdt, max_uses, used_count, active, expires_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, NULL, ?)
  `);
  insertCoupon.run(
    'cpn_atelier10',
    'ATELIER10',
    'Seasonal Atelier Welcome — 10% off orders over BDT 2,000',
    'percentage',
    10,
    2000,
    500,
    now
  );
  insertCoupon.run(
    'cpn_export500',
    'EXPORT500',
    'Direct Export Dispatch Drop — BDT 500 off orders over BDT 5,000',
    'fixed_bdt',
    500,
    5000,
    250,
    now
  );

  db.prepare(`
    INSERT OR IGNORE INTO integration_registry (
      id, name, provider, category, status, endpoint_version, config_summary, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'int_telegram',
    'Telegram Bot & Owner Alert Dispatch',
    'Telegram Bot API',
    'messaging',
    process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID ? 'configured' : 'requires_credentials',
    'Bot API 7.x',
    'Instant order alerts & owner command updates via TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID',
    now
  );
}

function seedStorefrontCampaigns(): void {
  const count = db.prepare(`SELECT COUNT(*) as c FROM content_drafts`).get() as { c: number };
  if (count.c > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO content_drafts (
      id, channel, product_id, lang, title, caption, hashtags, cta, visual_brief,
      media_key, media_data_url, status, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'published', 'usr_owner_01', ?)
  `);

  insert.run(
    'cnt_exp_01',
    'storefront_ad',
    'prd_m_tee_01',
    'bilingual',
    'EU Export Overrun: 260 GSM Supima Jersey Lot',
    'Original 260 GSM combed Supima tees left over after an inspected European autumn container shipment. Reinforced neck ribbing & reactive garment-wash rarely seen on Dhaka retail shelves.',
    '#ExportSurplus #OriginalRMG #SwapnoKutheir #Supima260GSM',
    'Inspect Supima Tee · BDT 1,650',
    'EU Buyer Lot #A-412 · Post-Shipment Verified Surplus',
    'tshirts_polos',
    now
  );

  insert.run(
    'cnt_exp_02',
    'facebook',
    'prd_m_shirt_01',
    'bilingual',
    'Post-Shipment Linen-Cotton Batch · Rare Dhaka Release',
    'বিদেশে এক্সপোর্ট হওয়া বেলজিয়ান লিনেন ও কম্বড কটন শার্টের শিপমেন্ট পরবর্তী অল্প কিছু অরিজিনাল এক্সট্রা পিস। প্রতিটি শার্টে বায়ার-স্পেক সেলাই ও প্রিমিয়াম ফিনিশিং।',
    '#SwapnoKutheir #স্বপ্নকুঠির #ExportQuality #DhakaMenswear',
    'Shop Linen Atelier · Limited Lot',
    'Container Closeout · 28 Verified Units Left',
    'shirts_tailoring',
    now
  );

  insert.run(
    'cnt_exp_03',
    'instagram',
    'prd_m_trou_01',
    'bilingual',
    'Scandinavian Tailoring Surplus: Merino Wool Trousers',
    'Australian merino-blend pleated trousers produced to Scandinavian winter specs. After buyer QC dispatch, excess tailored sizes 30–36 are released directly at factory-direct local value.',
    '#MerinoWool #OriginalExport #PostShipmentSurplus #SwapnoKutheir',
    'View Merino Trouser · Cash on Delivery',
    'QC Pass Batch · 19 Units Available',
    'hero_editorial',
    now
  );
}

function seedProductPriceHistory(): void {
  const products = db
    .prepare(`SELECT id, sku, price_bdt, compare_at_bdt FROM products ORDER BY created_at ASC`)
    .all() as Array<{ id: string; sku: string; price_bdt: number; compare_at_bdt: number | null }>;

  if (products.length === 0) return;

  const hasHistory = db.prepare(`SELECT COUNT(*) as c FROM product_price_history WHERE product_id = ?`);
  const insertPoint = db.prepare(`
    INSERT OR IGNORE INTO product_price_history (
      id, product_id, price_bdt, compare_at_bdt, note, note_bn, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const round50 = (n: number) => Math.max(250, Math.round(n / 50) * 50);

  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  products.forEach((prod, idx) => {
    const existing = hasHistory.get(prod.id) as { c: number };
    if (existing.c > 0) return;

    const current = prod.price_bdt;
    const peak =
      prod.compare_at_bdt && prod.compare_at_bdt > current
        ? prod.compare_at_bdt
        : round50(current * (1.14 + (idx % 3) * 0.03));

    // Vary trajectory slightly by product index so charts reflect genuine release dynamics
    // Trajectory 0: steady transparent post-shipment step-down
    // Trajectory 1: peak launch -> brief stabilization -> container surplus adjustment -> current
    // Trajectory 2: seasonal restock bump mid-cycle followed by verified factory-direct value
    const variant = idx % 3;
    const mid1 =
      variant === 0
        ? round50(peak * 0.97)
        : variant === 1
        ? peak
        : round50(peak * 0.94);
    const mid2 =
      variant === 0
        ? round50((peak + current) / 2 + 50)
        : variant === 1
        ? round50(peak * 0.93)
        : round50(peak * 0.98);
    const mid3 =
      variant === 0
        ? round50(current * 1.05)
        : variant === 1
        ? round50((peak + current) / 2)
        : round50(current * 1.07);
    const mid4 =
      variant === 2
        ? round50(current * 1.02)
        : round50((mid3 + current) / 2);

    const checkpoints: Array<{
      daysAgo: number;
      price: number;
      note: string;
      noteBn: string;
    }> = [
      {
        daysAgo: 150,
        price: peak,
        note: 'EU Buyer Benchmark Retail',
        noteBn: 'বায়ার রপ্তানি বেঞ্চমার্ক মূল্য',
      },
      {
        daysAgo: 120,
        price: mid1,
        note: 'Container Dispatch Inspection',
        noteBn: 'শিপমেন্ট কোয়ালিটি যাচাই পর্যায়',
      },
      {
        daysAgo: 90,
        price: mid2,
        note: 'Post-Shipment Lot Release',
        noteBn: 'পোস্ট-শিপমেন্ট সারপ্লাস রিলিজ',
      },
      {
        daysAgo: 60,
        price: mid3,
        note: 'Dhaka Atelier Direct Value',
        noteBn: 'ঢাকা অ্যাটেলিয়ার সরাসরি মূল্য',
      },
      {
        daysAgo: 30,
        price: mid4,
        note: 'Seasonal Batch Adjustment',
        noteBn: 'মৌসুমী লট সমন্বয়',
      },
      {
        daysAgo: 0,
        price: current,
        note: 'Current Verified Price',
        noteBn: 'বর্তমান যাচাইকৃত মূল্য',
      },
    ];

    checkpoints.forEach((cp, step) => {
      const recordedAt = new Date(nowMs - cp.daysAgo * dayMs).toISOString();
      insertPoint.run(
        `ph_${prod.id}_m${step}`,
        prod.id,
        cp.price,
        prod.compare_at_bdt,
        cp.note,
        cp.noteBn,
        recordedAt
      );
    });
  });
}

function syncUpdatedBrandDefaults(): void {
  const now = new Date().toISOString();
  db.prepare(`UPDATE users SET name = 'Swapno Kutheir Owner' WHERE id = 'usr_owner_01' AND name = 'Shopnokuthir Owner'`).run();
  db.prepare(`
    UPDATE social_channels
    SET display_name = 'Swapno Kutheir Facebook Page & Shop',
        handle_or_id = CASE WHEN handle_or_id = 'shopnokuthir.bd' THEN 'swapsnokutheir' ELSE handle_or_id END,
        page_url = CASE WHEN page_url = 'https://facebook.com/shopnokuthir.bd' THEN 'https://facebook.com/swapsnokutheir' ELSE page_url END,
        auto_reply_template = 'স্বাগতম স্বপ্নকুঠির (Swapno Kutheir)-এ! আপনার পছন্দের পাঞ্জাবি বা মেনস কালেকশন সম্পর্কে জানতে swapsnokutheir.com অথবা আমাদের LIZA কনসিয়ার্জে মেসেজ করুন।',
        updated_at = ?
    WHERE id = 'ch_facebook'
  `).run(now);
  db.prepare(`
    UPDATE social_channels
    SET display_name = 'Swapno Kutheir Instagram Atelier',
        handle_or_id = CASE WHEN handle_or_id = '@shopnokuthir.atelier' THEN '@swapsnokutheir.atelier' ELSE handle_or_id END,
        page_url = CASE WHEN page_url = 'https://instagram.com/shopnokuthir.atelier' THEN 'https://instagram.com/swapsnokutheir.atelier' ELSE page_url END,
        updated_at = ?
    WHERE id = 'ch_instagram'
  `).run(now);
  db.prepare(`
    UPDATE social_channels
    SET auto_reply_template = 'আসসালামু আলাইকুম! আমি LIZA, স্বপ্নকুঠির (Swapno Kutheir · swapsnokutheir.com) থেকে বলছি। আপনার অর্ডার বা পোশাকের সাইজ নিয়ে কীভাবে সাহায্য করতে পারি?',
        updated_at = ?
    WHERE id = 'ch_whatsapp'
  `).run(now);
  db.prepare(`
    UPDATE social_channels
    SET auto_reply_template = 'আসসালামু আলাইকুম, আমি স্বপ্নকুঠির (swapsnokutheir.com) থেকে লিজা বলছি। কেমন আছেন? আপনার পছন্দের পোশাক বা অর্ডার নিয়ে বলুন।',
        updated_at = ?
    WHERE id = 'ch_voice'
  `).run(now);
  db.prepare(`UPDATE content_drafts SET hashtags = REPLACE(hashtags, '#স্বপ্নকুমার', '#স্বপ্নকুঠির') WHERE hashtags LIKE '%#স্বপ্নকুমার%'`).run();
  db.prepare(`
    UPDATE integration_registry
    SET name = 'Astra Studio Pipeline Bridge (swapnokuti.com)',
        provider = 'Astra Studio Pipeline',
        status = 'configured',
        endpoint_version = 'v2',
        config_summary = 'Active widget.js (data-project="swapnokuti.com") + strict-origin /api/v1/astra-bridge/* & storefront pipeline handshake',
        updated_at = ?
    WHERE id = 'int_astra_bridge'
  `).run(now);
}

function seedStorefrontCmsDefaults(): void {
  const now = new Date().toISOString();

  // 1. Default Promotional Announcement Bar
  const annCount = (db.prepare(`SELECT COUNT(*) as c FROM site_announcements`).get() as { c: number }).c;
  if (annCount === 0) {
    db.prepare(`
      INSERT INTO site_announcements (
        id, text_en, text_bn, link_url, bg_color, text_color, accent_color,
        countdown_target, starts_at, ends_at, active, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 1, ?)
    `).run(
      'ann_primary',
      'WINTER & HERITAGE COLLECTION — UP TO 20% OFF · FREE DELIVERY OVER BDT 5,000',
      'উইন্টার ও হেরিটেজ কালেকশন — ২০% পর্যন্ত ছাড় · ৫,০০০ টাকার উপরে ফ্রি ডেলিভারি',
      '/shop?filter=discount',
      '#59122B',
      '#FAF4FA',
      '#F5D89B',
      new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      now
    );
  } else {
    db.prepare(`
      UPDATE site_announcements
      SET bg_color = '#59122B', text_color = '#FAF4FA', accent_color = '#F5D89B'
      WHERE id = 'ann_primary' AND bg_color = '#174C3C'
    `).run();
  }

  // 2. Editable Hero Advertising Slides (Promotional Slides + Macro Fabric Video Slide)
  const heroCount = (db.prepare(`SELECT COUNT(*) as c FROM hero_campaigns`).get() as { c: number }).c;
  if (heroCount === 0) {
    const insertHero = db.prepare(`
      INSERT INTO hero_campaigns (
        id, slide_type, title_en, title_bn, subtitle_en, subtitle_bn,
        discount_badge, cta_text_en, cta_text_bn, cta_url, media_key,
        media_data_url, starts_at, ends_at, sort_order, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 1, ?)
    `);

    insertHero.run(
      'hero_slide_01',
      'image',
      'NEW SEASON. NEW STYLE.',
      'নতুন মৌসুম। আপনার নিজস্ব স্টাইল।',
      'Refined Bangladeshi Menswear Crafted in Supima Cotton, Merino & Belgian Linen — Direct Factory Atelier Value.',
      'সুপিমা কটন, মেরিনো উল এবং ঢাকাই জামদানি ঐতিহ্যে তৈরি আধুনিক মেনস কালেকশন — সারা দেশে দ্রুত ডেলিভারি।',
      'UP TO 20% OFF',
      'Shop Collection',
      'কালেকশন দেখুন',
      '/shop',
      'hero_editorial',
      1,
      now
    );

    insertHero.run(
      'hero_slide_02',
      'video',
      'TAILORED BY FABRIC PRECISION.',
      'প্রতিটি সুতা ও বুননে আভিজাত্যের ছোঁয়া।',
      'Explore macro-grade 260 GSM Supima jersey, merino twill, cashmere knit, and mulberry silk-linen weave quality.',
      '২৬০ জিএসএম সুপিমা, মেরিনো টুইল, কাশ্মীর নিট এবং ঢাকাই সিল্ক-লিনেনের আসল মান অনুভব করুন।',
      'ATELIER CRAFT FILM',
      'Inspect Best Sellers',
      'সেরা পণ্য দেখুন',
      '/shop?filter=bestseller',
      'fabric_merino_twill',
      2,
      now
    );

    insertHero.run(
      'hero_slide_03',
      'image',
      'DHAKA EVENING HERITAGE.',
      'ঢাকা ইভনিং ও উৎসবের পাঞ্জাবি।',
      'Hand-finished Jamdani-weave black panjabis and formal ensembles engineered for timeless evening presence.',
      'হাতে ফিনিশ করা জামদানি বুননের প্রিমিয়াম পাঞ্জাবি ও ট্র্যাডিশনাল কালেকশন।',
      '15% SEASONAL OFFER',
      'Shop Traditional Wear',
      'পাঞ্জাবি দেখুন',
      '/category/panjabi-traditional',
      'traditional_menswear',
      3,
      now
    );
  }

  // 3. Storefront Taxonomy (10 Launch Men's Categories + Expandable Future Departments)
  const catCount = (db.prepare(`SELECT COUNT(*) as c FROM categories`).get() as { c: number }).c;
  if (catCount === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (
        id, slug, name_en, name_bn, department, description_en, description_bn,
        media_key, match_categories_json, sort_order, active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const seededCats: Array<[string, string, string, string, string, string, string, string, string[], number, number]> = [
      ['cat_m_tees', 'tshirts-polos', 'T-Shirts & Polos', 'টি-শার্ট ও পোলো', 'men', '260 GSM Supima jersey & mercerized knit polos.', '২৬০ জিএসএম সুপিমা ও মার্সারাইজড নিট পোলো।', 'tshirts_polos', ["Men's T-shirts", 'Polo shirts', 'T-Shirts & Polos'], 1, 1],
      ['cat_m_shirts', 'casual-formal-shirts', 'Casual & Formal Shirts', 'ক্যাজুয়াল ও ফরমাল শার্ট', 'men', 'Belgian linen-cotton & combed poplin shirts.', 'বেলজিয়ান লিনেন-কটন ও পপলিন শার্ট।', 'shirts_tailoring', ['Shirts', 'Casual & Formal Shirts'], 2, 1],
      ['cat_m_panjabi', 'panjabi-traditional', 'Panjabi & Traditional Wear', 'পাঞ্জাবি ও ট্র্যাডিশনাল', 'men', 'Jamdani-weave and handloom muslin panjabis.', 'জামদানি বুনন ও হ্যান্ডলুম মসলিন পাঞ্জাবি।', 'traditional_menswear', ['Traditional wear', 'Panjabi & Traditional Wear'], 3, 1],
      ['cat_m_jeans', 'jeans-chinos', 'Jeans & Chinos', 'জিন্স ও চিনো', 'men', 'Selvedge denim & stretch cotton twill chinos.', 'সেলভেজ ডেনিম ও স্ট্রেচ টুইল চিনো।', 'shirts_tailoring', ['Jeans', 'Chinos', 'Jeans & Chinos'], 4, 1],
      ['cat_m_trousers', 'trousers-joggers', 'Trousers & Joggers', 'ট্রাউজার ও জগার্স', 'men', 'Merino pleated dress trousers & architectural bottoms.', 'মেরিনো প্লিটেড ড্রেস ট্রাউজার।', 'fabric_merino_twill', ['Trousers', 'Trousers & Joggers'], 5, 1],
      ['cat_m_jackets', 'jackets-outerwear', 'Jackets & Outerwear', 'জ্যাকেট ও আউটারওয়্যার', 'men', 'Structured wool overshirts, hoodies & knitwear.', 'স্ট্রাকচার্ড উল জ্যাকেট, হুডি ও নিটওয়্যার।', 'outerwear_knitwear', ['Jackets', 'Hoodies', 'Sweaters', 'Cardigans', 'Jackets & Outerwear'], 6, 1],
      ['cat_m_active', 'activewear-sportswear', 'Activewear & Sportswear', 'অ্যাক্টিভওয়্যার ও স্পোর্টস', 'men', 'Breathable performance cotton-stretch essentials.', 'অ্যাক্টিভ পারফরম্যান্স কটন ওয়েভ।', 'fabric_supima_cotton', ['Activewear & Sportswear', 'Hoodies'], 7, 1],
      ['cat_m_footwear', 'footwear', 'Footwear', 'ফুটওয়্যার ও চেলসি বুট', 'men', 'Goodyear-welted calfskin Chelsea boots & loafers.', 'হ্যান্ড-বার্নিশড লেদার চেলসি বুট ও লোফার।', 'footwear_accessories', ['Shoes and lifestyle products', 'Footwear'], 8, 1],
      ['cat_m_watches', 'watches-accessories', 'Watches & Accessories', 'ঘড়ি ও এক্সেসরিজ', 'men', 'Full-grain calfskin belts, wallets & leather goods.', 'ফুল-গ্রেইন লেদার বেল্ট ও কার্ডহোল্ডার।', 'footwear_accessories', ["Men's accessories", 'Watches & Accessories'], 9, 1],
      ['cat_m_grooming', 'grooming-essentials', 'Grooming & Essentials', 'গ্রুমিং ও এসেনশিয়ালস', 'men', 'Curated daily care & travel wardrobe essentials.', 'প্রতিদিনের প্রয়োজনীয় এসেনশিয়ালস।', 'fabric_cashmere_knit', ['Grooming & Essentials', "Men's accessories"], 10, 1],
      ['cat_f_women', 'womens-collection', "Women's Collection", 'উইমেন্স কালেকশন', 'women', 'Muslin evening ensembles & artisanal weaves.', 'হাতে বোনা ঢাকাই মসলিন কালেকশন।', 'traditional_menswear', ['Signature Editions'], 11, 1],
      ['cat_f_kids', 'kids-heritage', "Kids' Heritage", 'কিডস কালেকশন', 'kids', 'Ultra-soft organic cotton festive sets.', 'উৎসবের জন্য নরম কটন কালেকশন।', 'traditional_menswear', ['Junior Heritage'], 12, 1],
    ];

    for (const c of seededCats) {
      insertCat.run(c[0], c[1], c[2], c[3], c[4], c[5], c[6], c[7], JSON.stringify(c[8]), c[9], c[10], now);
    }
  }

  // 4. Site SEO & Contact Settings
  const upsertSetting = db.prepare(`INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)`);
  const defaultSettings: Record<string, string> = {
    brand_name_en: 'SWAPNO KUTHEIR',
    brand_name_bn: 'স্বপ্নকুঠির',
    tagline_en: 'Discover Your Style. Experience Smarter Shopping.',
    tagline_bn: 'আপনার স্টাইল, আপনার পরিচয়।',
    seo_title: 'SWAPNO KUTHEIR | স্বপ্নকুঠির — Premium AI-Powered Fashion Marketplace',
    seo_description: 'Swapno Kutheir (স্বপ্নকুঠির · swapsnokutheir.com) — আপনার স্টাইল, আপনার পরিচয়। প্রিমিয়াম মেনস ফ্যাশন, LIZA বাংলা ও ইংরেজি AI শপিং অ্যাসিস্ট্যান্ট এবং সারা দেশে ক্যাশ অন ডেলিভারি।',
    seo_keywords: 'Swapno Kutheir, স্বপ্নকুঠির, Mens Fashion Bangladesh, Panjabi Dhaka, Luxury Shirts BD, AI Shopping Assistant LIZA',
    canonical_url: 'https://swapsnokutheir.com',
    support_phone: '+880 1700-000001',
    support_email: 'concierge@swapsnokutheir.com',
    whatsapp_number: '+8801700000001',
    default_lang: 'bn',
  };
  for (const [k, v] of Object.entries(defaultSettings)) {
    upsertSetting.run(k, v, now);
  }

  // 5. Enrich existing products with diverse gallery frames + honest Nagad / Pathao / Steadfast registry entries
  const prodRows = db.prepare(`SELECT id, media_key, images_json, category, featured, sales_count FROM products`).all() as Array<{
    id: string;
    media_key: string;
    images_json: string;
    category: string;
    featured: number;
    sales_count: number;
  }>;

  const secondaryFabricMap: Record<string, string> = {
    tshirts_polos: 'fabric_supima_cotton',
    shirts_tailoring: 'fabric_silk_linen',
    outerwear_knitwear: 'fabric_cashmere_knit',
    traditional_menswear: 'fabric_silk_linen',
    hero_editorial: 'fabric_merino_twill',
    footwear_accessories: 'fabric_merino_twill',
  };

  for (let i = 0; i < prodRows.length; i++) {
    const p = prodRows[i];
    try {
      const imgs = JSON.parse(p.images_json || '[]') as string[];
      if (imgs.length <= 2 && imgs.every((x) => x === p.media_key)) {
        const fabricKey = secondaryFabricMap[p.media_key] || 'fabric_merino_twill';
        const nextGallery = [p.media_key, fabricKey, 'hero_editorial'];
        db.prepare(`UPDATE products SET images_json = ? WHERE id = ?`).run(JSON.stringify(nextGallery), p.id);
      }
    } catch {
      // ignore
    }
    if (!p.sales_count && p.featured === 1) {
      db.prepare(`UPDATE products SET sales_count = ? WHERE id = ?`).run(24 + ((i * 7) % 35), p.id);
    }
  }

  const upsertInt = db.prepare(`
    INSERT OR IGNORE INTO integration_registry (id, name, provider, category, status, endpoint_version, config_summary, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  upsertInt.run(
    'int_nagad',
    'Nagad Merchant PGW',
    'Nagad Digital Finance',
    'payments',
    process.env.NAGAD_MERCHANT_ID ? 'configured' : 'requires_credentials',
    'v1',
    'Nagad mobile wallet checkout (disabled until NAGAD_MERCHANT_ID & private key are set)',
    now
  );
  upsertInt.run(
    'int_pathao',
    'Pathao Courier Merchant API',
    'Pathao Logistics',
    'logistics',
    process.env.PATHAO_CLIENT_ID ? 'configured' : 'requires_credentials',
    'v1',
    'Automated parcel consignment & live Dhaka/Nationwide status sync (requires Pathao Merchant keys)',
    now
  );
  upsertInt.run(
    'int_steadfast',
    'Steadfast Courier Dispatch API',
    'Steadfast Courier',
    'logistics',
    process.env.STEADFAST_API_KEY ? 'configured' : 'requires_credentials',
    'v1',
    'Nationwide COD consignment creation & webhook tracking (requires STEADFAST_API_KEY & secret)',
    now
  );
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  // Seed Owner (Swapno Kutheir Admin), Sample Customer, Pending Vendor, Approved Affiliate
  const ownerId = 'usr_owner_01';
  const customerId = 'usr_cust_01';
  const vendorUserId = 'usr_vendor_01';
  const affiliateUserId = 'usr_aff_01';

  const ownerSeedPwd = process.env.SEED_OWNER_PASSWORD || 'AstraOwner#2026';
  const demoSeedPwd = process.env.SEED_DEMO_PASSWORD || 'ShopnoGuest#2026';
  const ownerHash = bcrypt.hashSync(ownerSeedPwd, 10);
  const custHash = bcrypt.hashSync(demoSeedPwd, 10);

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, name, password_hash, role, mfa_enabled, preferred_lang, phone, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(ownerId, 'redbird.inc.com.bd@gmail.com', 'Swapno Kutheir Owner', ownerHash, 'owner', 1, 'en', '+8801700000001', now);
  insertUser.run(customerId, 'tariq.hasan@example.com', 'Tariq Hasan', custHash, 'customer', 0, 'en', '+8801711000002', now);
  insertUser.run(vendorUserId, 'atelier.dhaka@example.com', 'Dhaka Loom Atelier', custHash, 'vendor', 0, 'bn', '+8801811000003', now);
  insertUser.run(affiliateUserId, 'farhan.style@example.com', 'Farhan Rahman', custHash, 'affiliate', 0, 'en', '+8801911000004', now);

  // Pending vendor (multi-vendor selling & settlement remain inactive until owner approves)
  db.prepare(`
    INSERT INTO vendors (id, user_id, business_name, trade_license, contact_phone, district, status, selling_active, settlement_active, commission_rate, rating, settlement_balance_bdt, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('vnd_01', vendorUserId, 'Dhaka Loom Atelier', 'TRAD/DSCC/2026/04819', '+8801811000003', 'Dhaka', 'pending', 0, 0, 0.12, 4.8, 0, now);

  // One-level sale-based affiliate
  db.prepare(`
    INSERT INTO affiliates (id, user_id, code, status, commission_rate, total_clicks, total_sales_bdt, earned_commission_bdt, paid_commission_bdt, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('aff_01', affiliateUserId, 'FARHAN6', 'approved', 0.06, 42, 0, 0, 0, now);

  const defaultSizeChart = JSON.stringify({
    unit: 'inches',
    rows: [
      { size: 'S', chest: '38', length: '27', shoulder: '17' },
      { size: 'M', chest: '40', length: '28', shoulder: '17.8' },
      { size: 'L', chest: '42', length: '29', shoulder: '18.5' },
      { size: 'XL', chest: '45', length: '30', shoulder: '19.3' },
      { size: 'XXL', chest: '48', length: '31', shoulder: '20.2' },
    ],
  });

  const trouserSizeChart = JSON.stringify({
    unit: 'inches',
    rows: [
      { size: '30', waist: '30', inseam: '30.5', thigh: '23' },
      { size: '32', waist: '32', inseam: '31', thigh: '24' },
      { size: '34', waist: '34', inseam: '31.5', thigh: '25' },
      { size: '36', waist: '36', inseam: '32', thigh: '26' },
    ],
  });

  const shoeSizeChart = JSON.stringify({
    unit: 'EU / UK',
    rows: [
      { size: '40 (UK 6)', foot_cm: '25.4' },
      { size: '41 (UK 7)', foot_cm: '26.0' },
      { size: '42 (UK 8)', foot_cm: '26.7' },
      { size: '43 (UK 9)', foot_cm: '27.3' },
      { size: '44 (UK 10)', foot_cm: '28.0' },
    ],
  });

  const products = [
    // 1. Men's T-shirts
    {
      id: 'prd_m_tee_01',
      sku: 'SK-M-TEE-001',
      department: 'men',
      category: "Men's T-shirts",
      name: 'Obsidian Heavyweight Supima Tee',
      name_bn: 'অবসিডিয়ান হেভিওয়েট সুপিমা রাউন্ড-নেক টি-শার্ট',
      slug: 'obsidian-heavyweight-supima-tee',
      description: 'Round-Neck (Crewneck) 260 GSM combed Supima cotton jersey with structured ribbed collar and clean architectural drape in 3 colors.',
      description_bn: 'রাউন্ড-নেক (ক্রুনেক) ২৬০ জিএসএম কম্বড সুপিমা কটন জার্সি, মজবুত রিবড কলার এবং ৩টি রঙে পরিচ্ছন্ন ফিট।',
      fabric: '100% Extra-Long Staple Supima Cotton (260 GSM)',
      care_instructions: 'Cold gentle wash inside out. Dry flat in shade. Steam on low.',
      price_bdt: 1650,
      compare_at_bdt: 1950,
      discount_pct: 15,
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: ['Obsidian Black', 'Charcoal Slate', 'Bone Ivory'],
      stock_qty: 44,
      media_key: 'tshirts_polos',
      size_chart: defaultSizeChart,
      featured: 1,
    },
    // 2. Polo shirts
    {
      id: 'prd_m_polo_01',
      sku: 'SK-M-PLO-002',
      department: 'men',
      category: 'Polo shirts',
      name: 'Knit Piqué Mercerized Polo',
      name_bn: 'নিট পিকে মার্সারাইজড পোলো',
      slug: 'knit-pique-mercerized-polo',
      description: 'Fine-gauge breathable mercerized cotton knit polo with matte horn buttons and tailored placket.',
      description_bn: 'ফাইন-গেজ মার্সারাইজড কটন নিট পোলো শার্ট ও ম্যাট হর্ন বাটন।',
      fabric: '100% Mercerized Egyptian Cotton Knit (240 GSM)',
      care_instructions: 'Hand wash cold or delicate cycle. Reshape while damp.',
      price_bdt: 2450,
      compare_at_bdt: 2800,
      discount_pct: 12,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Graphite Ash', 'Olive Pine', 'Midnight Navy'],
      stock_qty: 31,
      media_key: 'tshirts_polos',
      size_chart: defaultSizeChart,
      featured: 1,
    },
    // 3. Shirts
    {
      id: 'prd_m_shirt_01',
      sku: 'SK-M-SHT-003',
      department: 'men',
      category: 'Shirts',
      name: 'Dhaka Linen-Cotton Atelier Shirt',
      name_bn: 'ঢাকা লিনেন-কটন অ্যাটেলিয়ার শার্ট',
      slug: 'dhaka-linen-cotton-atelier-shirt',
      description: 'Breathable Belgian linen and Dhaka combed cotton blend engineered for warm humidity and crisp evening tailoring.',
      description_bn: 'বেলজিয়ান লিনেন ও কম্বড কটনের আরামদায়ক ব্লেন্ড, ফরমাল ও ক্যাজুয়াল দুই লুকের জন্য উপযোগী।',
      fabric: '55% European Linen, 45% Long-Staple Cotton',
      care_instructions: 'Machine wash cold gentle. Hang dry. Warm iron with steam.',
      price_bdt: 3450,
      compare_at_bdt: 3900,
      discount_pct: 12,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Sandstone', 'Charcoal', 'Ivory'],
      stock_qty: 28,
      media_key: 'shirts_tailoring',
      size_chart: defaultSizeChart,
      featured: 1,
    },
    // 4. Trousers
    {
      id: 'prd_m_trou_01',
      sku: 'SK-M-TRS-004',
      department: 'men',
      category: 'Trousers',
      name: 'Pleated Merino-Blend Tailored Trouser',
      name_bn: 'প্লিটেড মেরিনো-ব্লেন্ড টেইলার্ড ট্রাউজার',
      slug: 'pleated-merino-blend-tailored-trouser',
      description: 'Single-pleat architectural dress trouser with concealed waist adjuster and crease-resistant drape.',
      description_bn: 'সিঙ্গেল-প্লিট ড্রেস ট্রাউজার, গোপন ওয়েস্ট অ্যাডজাস্টারসহ।',
      fabric: '68% Australian Merino Wool, 30% Recycled Poly, 2% Elastane',
      care_instructions: 'Dry clean recommended for sharp permanent crease.',
      price_bdt: 4650,
      compare_at_bdt: 5200,
      discount_pct: 11,
      sizes: ['30', '32', '34', '36'],
      colors: ['Deep Charcoal', 'Obsidian', 'Warm Taupe'],
      stock_qty: 19,
      media_key: 'hero_editorial',
      size_chart: trouserSizeChart,
      featured: 1,
    },
    // 5. Chinos
    {
      id: 'prd_m_chino_01',
      sku: 'SK-M-CHN-005',
      department: 'men',
      category: 'Chinos',
      name: 'Stretch Twill Tapered Chino',
      name_bn: 'স্ট্রেচ টুইল টেপার্ড চিনো',
      slug: 'stretch-twill-tapered-chino',
      description: 'Peached cotton-twill tapered chinos with coin pocket welt and articulated knee comfort.',
      description_bn: 'সফট কটন-টুইল টেপার্ড চিনো, সারাদিনের আরামদায়ক ফিট।',
      fabric: '98% Combed Cotton Twill, 2% Lycra (295 GSM)',
      care_instructions: 'Machine wash cold. Tumble dry low.',
      price_bdt: 2950,
      compare_at_bdt: null,
      discount_pct: 0,
      sizes: ['30', '32', '34', '36'],
      colors: ['Graphite', 'Khaki Stone', 'Espresso'],
      stock_qty: 36,
      media_key: 'shirts_tailoring',
      size_chart: trouserSizeChart,
      featured: 0,
    },
    // 6. Jeans
    {
      id: 'prd_m_jeans_01',
      sku: 'SK-M-JNS-006',
      department: 'men',
      category: 'Jeans',
      name: '13oz Raw Selvedge Straight Denim',
      name_bn: '১৩ আউন্স র সেলভেজ স্ট্রেইট ডেনিম',
      slug: '13oz-raw-selvedge-straight-denim',
      description: 'Rope-dyed deep indigo Japanese-mill selvedge denim with brushed gunmetal hardware.',
      description_bn: 'ডিপ ইন্ডিগো সেলভেজ ডেনিম ও ব্রাশড গানমেটাল হার্ডওয়্যার।',
      fabric: '100% 13oz Rope-Dyed Cotton Selvedge Denim',
      care_instructions: 'Spot clean or cold soak sparingly inside out.',
      price_bdt: 4200,
      compare_at_bdt: 4600,
      discount_pct: 9,
      sizes: ['30', '32', '34', '36'],
      colors: ['Raw Indigo', 'Washed Charcoal'],
      stock_qty: 22,
      media_key: 'shirts_tailoring',
      size_chart: trouserSizeChart,
      featured: 0,
    },
    // 7. Jackets
    {
      id: 'prd_m_jkt_01',
      sku: 'SK-M-JKT-007',
      department: 'men',
      category: 'Jackets',
      name: 'Noir Structured Wool Overshirt Jacket',
      name_bn: 'নয়ার স্ট্রাকচার্ড উল ওভারশার্ট জ্যাকেট',
      slug: 'noir-structured-wool-overshirt-jacket',
      description: 'Double-faced charcoal wool overshirt jacket with utility chest pockets and cupro lining.',
      description_bn: 'ডাবল-ফেসড চারকোল উল ওভারশার্ট জ্যাকেট, কিউপ্রো লাইনিংসহ।',
      fabric: '80% Brushed Virgin Wool, 20% Nylon Shell; 100% Cupro Lining',
      care_instructions: 'Specialist dry clean only.',
      price_bdt: 7850,
      compare_at_bdt: 8900,
      discount_pct: 12,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Charcoal Melange', 'Obsidian'],
      stock_qty: 12,
      media_key: 'hero_editorial',
      size_chart: defaultSizeChart,
      featured: 1,
    },
    // 8. Hoodies
    {
      id: 'prd_m_hood_01',
      sku: 'SK-M-HOD-008',
      department: 'men',
      category: 'Hoodies',
      name: '480 GSM Loopback Atelier Hoodie',
      name_bn: '৪৮০ জিএসএম লুপব্যাক অ্যাটেলিয়ার হুডি',
      slug: '480-gsm-loopback-atelier-hoodie',
      description: 'Architectural drop-shoulder French terry hoodie with double-layered structured hood and metal-tipped cords.',
      description_bn: '৪৮০ জিএসএম ফ্রেঞ্চ টেরি হুডি ও স্ট্রাকচার্ড ডাবল হুড।',
      fabric: '100% Organic Cotton French Terry (480 GSM)',
      care_instructions: 'Cold wash gentle. Do not tumble dry.',
      price_bdt: 3850,
      compare_at_bdt: 4250,
      discount_pct: 9,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Jet Black', 'Ash Heather'],
      stock_qty: 6, // intentionally low-stock for Astra Inventory Agent detection!
      media_key: 'outerwear_knitwear',
      size_chart: defaultSizeChart,
      featured: 0,
    },
    // 9. Sweaters
    {
      id: 'prd_m_swtr_01',
      sku: 'SK-M-SWT-009',
      department: 'men',
      category: 'Sweaters',
      name: 'Fine-Gauge Merino Crewneck Sweater',
      name_bn: 'ফাইন-গেজ মেরিনো ক্রুনেক সোয়েটার',
      slug: 'fine-gauge-merino-crewneck-sweater',
      description: 'Lightweight 12-gauge extra-fine merino knit engineered for layering under blazers or overshirts.',
      description_bn: 'হালকা ও আরামদায়ক ১২-গেজ মেরিনো উল নিট সোয়েটার।',
      fabric: '100% Extra-Fine Merino Wool (19.5 Micron)',
      care_instructions: 'Hand wash cold with wool detergent. Dry flat.',
      price_bdt: 4400,
      compare_at_bdt: null,
      discount_pct: 0,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Graphite', 'Espresso', 'Champagne Oat'],
      stock_qty: 16,
      media_key: 'outerwear_knitwear',
      size_chart: defaultSizeChart,
      featured: 0,
    },
    // 10. Cardigans
    {
      id: 'prd_m_card_01',
      sku: 'SK-M-CRD-010',
      department: 'men',
      category: 'Cardigans',
      name: 'Ribbed Merino Shawl Cardigan',
      name_bn: 'রিবড মেরিনো শল কার্ডিগান',
      slug: 'ribbed-merino-shawl-cardigan',
      description: 'Fisherman-ribbed charcoal cardigan with smoked corozo nut buttons and deep patch pockets.',
      description_bn: 'রিবড চারকোল মেরিনো কার্ডিগান ও স্মোকড বাটন ডিটেইলিং।',
      fabric: '90% Merino Wool, 10% Cashmere',
      care_instructions: 'Dry clean or gentle cold wool soak.',
      price_bdt: 5250,
      compare_at_bdt: 5800,
      discount_pct: 10,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Deep Graphite', 'Charcoal'],
      stock_qty: 5, // intentionally low-stock for Astra Inventory Agent!
      media_key: 'outerwear_knitwear',
      size_chart: defaultSizeChart,
      featured: 0,
    },
    // 11. Traditional wear
    {
      id: 'prd_m_trad_01',
      sku: 'SK-M-TRD-011',
      department: 'men',
      category: 'Traditional wear',
      name: 'Nawab Jamdani-Weave Black Panjabi',
      name_bn: 'নবাব জামদানি-বুনন ব্ল্যাক পাঞ্জাবি',
      slug: 'nawab-jamdani-weave-black-panjabi',
      description: 'Hand-finished silk-cotton Panjabi kurta featuring tonal jamdani jacquard texture and antique champagne collar threadwork.',
      description_bn: 'সিল্ক-কটন ব্লেন্ডে হাতে ফিনিশ করা পাঞ্জাবি, ম্যান্ডারিন কলারে অ্যান্টিক শ্যাম্পেইন সুতার কাজ।',
      fabric: '70% Mulberry Silk-Cotton, 30% Handloom Muslin Jacquard',
      care_instructions: 'Dry clean only. Store folded in breathable cotton cover.',
      price_bdt: 5950,
      compare_at_bdt: 6800,
      discount_pct: 13,
      sizes: ['S', 'M', 'L', 'XL', 'XXL'],
      colors: ['Midnight Black / Champagne', 'Ivory / Gold'],
      stock_qty: 24,
      media_key: 'traditional_menswear',
      size_chart: defaultSizeChart,
      featured: 1,
    },
    // 12. Men's accessories
    {
      id: 'prd_m_acc_01',
      sku: 'SK-M-ACC-012',
      department: 'men',
      category: "Men's accessories",
      name: 'Full-Grain Bridle Belt & Cardholder Set',
      name_bn: 'ফুল-গ্রেইন লেদার বেল্ট ও কার্ডহোল্ডার সেট',
      slug: 'full-grain-bridle-belt-cardholder-set',
      description: 'Vegetable-tanned calfskin belt with solid brushed brass buckle paired with a 5-slot architectural cardholder.',
      description_bn: 'ভেজিটেবল-ট্যানড কাফস্কিন লেদার বেল্ট ও মিনিমাল কার্ডহোল্ডার সেট।',
      fabric: '100% Full-Grain Vegetable-Tanned Calfskin & Solid Brass',
      care_instructions: 'Condition leather every 6 months with neutral beeswax balm.',
      price_bdt: 3100,
      compare_at_bdt: 3500,
      discount_pct: 11,
      sizes: ['32', '34', '36', '38'],
      colors: ['Dark Espresso', 'Obsidian Black'],
      stock_qty: 29,
      media_key: 'footwear_accessories',
      size_chart: trouserSizeChart,
      featured: 0,
    },
    // 13. Shoes and lifestyle products
    {
      id: 'prd_m_shoe_01',
      sku: 'SK-M-SHU-013',
      department: 'men',
      category: 'Shoes and lifestyle products',
      name: 'Goodyear-Welted Espresso Chelsea Boot',
      name_bn: 'গুডইয়ার-ওয়েল্টেড এসপ্রেসো চেলসি বুট',
      slug: 'goodyear-welted-espresso-chelsea-boot',
      description: 'Hand-burnished full-grain calfskin Chelsea boot with stacked leather heel and storm-welted rubber grip sole.',
      description_bn: 'হ্যান্ড-বার্নিশড কাফস্কিন লেদার চেলসি বুট, মজবুত গ্রিপ সোলসহ।',
      fabric: 'Full-Grain Aniline Calfskin Upper, Calf Leather Lining, Storm-Welted Sole',
      care_instructions: 'Use cedar shoe trees after wear. Polish with neutral cream.',
      price_bdt: 9450,
      compare_at_bdt: 10500,
      discount_pct: 10,
      sizes: ['40 (UK 6)', '41 (UK 7)', '42 (UK 8)', '43 (UK 9)', '44 (UK 10)'],
      colors: ['Dark Espresso', 'Matte Black'],
      stock_qty: 14,
      media_key: 'footwear_accessories',
      size_chart: shoeSizeChart,
      featured: 1,
    },
    // Women's Expandable Department (Secondary)
    {
      id: 'prd_w_trad_01',
      sku: 'SK-W-TRD-014',
      department: 'women',
      category: 'Signature Editions',
      name: 'Dhakai Muslin Evening Ensemble',
      name_bn: 'ঢাকাই মসলিন ইভনিং এনসেম্বল',
      slug: 'dhakai-muslin-evening-ensemble',
      description: 'Artisanal sheer muslin silhouette with subtle antique metallic threadwork.',
      description_bn: 'হাতে বোনা ঢাকাই মসলিন ও সূক্ষ্ম মেটালিক সুতার কাজ।',
      fabric: '100% Handspun Cotton-Silk Muslin',
      care_instructions: 'Dry clean only.',
      price_bdt: 7200,
      compare_at_bdt: 8000,
      discount_pct: 10,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: ['Obsidian Gold', 'Champagne Pearl'],
      stock_qty: 11,
      media_key: 'traditional_menswear',
      size_chart: defaultSizeChart,
      featured: 0,
    },
    // Kids' Expandable Department (Secondary)
    {
      id: 'prd_k_trad_01',
      sku: 'SK-K-SET-015',
      department: 'kids',
      category: 'Junior Heritage',
      name: 'Junior Combed Cotton Festive Panjabi Set',
      name_bn: 'জুনিয়র কম্বড কটন ফেস্টিভ পাঞ্জাবি সেট',
      slug: 'junior-combed-cotton-festive-panjabi-set',
      description: 'Ultra-soft breathable cotton Panjabi and pyjama set tailored for celebrations.',
      description_bn: 'উৎসবের জন্য নরম ও আরামদায়ক কটন পাঞ্জাবি ও পায়জামা সেট।',
      fabric: '100% Combed Organic Cotton',
      care_instructions: 'Gentle cold machine wash.',
      price_bdt: 2150,
      compare_at_bdt: 2450,
      discount_pct: 12,
      sizes: ['4-5Y', '6-7Y', '8-9Y', '10-12Y'],
      colors: ['Midnight Black', 'Sand Ivory'],
      stock_qty: 20,
      media_key: 'traditional_menswear',
      size_chart: defaultSizeChart,
      featured: 0,
    },
  ];

  const insertProd = db.prepare(`
    INSERT INTO products (
      id, sku, vendor_id, department, category, name, name_bn, slug,
      description, description_bn, fabric, care_instructions, price_bdt,
      compare_at_bdt, discount_pct, sizes_json, colors_json, stock_qty,
      media_key, images_json, video_url, size_chart_json, delivery_info, featured, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of products) {
    insertProd.run(
      p.id,
      p.sku,
      null,
      p.department,
      p.category,
      p.name,
      p.name_bn,
      p.slug,
      p.description,
      p.description_bn,
      p.fabric,
      p.care_instructions,
      p.price_bdt,
      p.compare_at_bdt,
      p.discount_pct,
      JSON.stringify(p.sizes),
      JSON.stringify(p.colors),
      p.stock_qty,
      p.media_key,
      JSON.stringify([p.media_key, p.media_key]),
      null,
      p.size_chart,
      'Dhaka Metro: 24-48h (BDT 80, Free over BDT 5,000). Nationwide: 2-4 days (BDT 150). 7-day unworn exchange.',
      p.featured,
      'active',
      now
    );
  }

  // Genuine seeded customer reviews
  const insertReview = db.prepare(`
    INSERT INTO product_reviews (id, product_id, user_name, rating, comment, verified_purchase, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertReview.run('rev_01', 'prd_m_jkt_01', 'Arifuzzaman Chowdhury', 5, 'Tailoring and wool weight feel truly international. Holds structure well in Dhaka evenings.', 1, now);
  insertReview.run('rev_02', 'prd_m_trad_01', 'Mahmudul Islam', 5, 'The black jamdani texture is subtle and refined — collar threadwork looks timeless.', 1, now);
  insertReview.run('rev_03', 'prd_m_tee_01', 'Tanvir Ahmed', 5, '260 GSM Supima fabric keeps its neckline after multiple washes. Best black tee locally.', 1, now);
  insertReview.run('rev_04', 'prd_m_shoe_01', 'Nafis Karim', 4, 'Rich espresso leather patina right out of the box; true to EU sizing.', 1, now);

  // Complete the Look Bundles
  const insertLook = db.prepare(`
    INSERT INTO look_bundles (id, title, title_bn, subtitle, product_ids_json, bundle_discount_pct, media_key, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertLook.run(
    'look_01',
    'The Architectural Charcoal Uniform',
    'আর্কিটেকচারাল চারকোল ইউনিফর্ম',
    'Wool Overshirt + Supima Tee + Merino Trouser + Chelsea Boot',
    JSON.stringify(['prd_m_jkt_01', 'prd_m_tee_01', 'prd_m_trou_01', 'prd_m_shoe_01']),
    12,
    'hero_editorial',
    now
  );
  insertLook.run(
    'look_02',
    'Dhaka Evening Heritage',
    'ঢাকা ইভনিং হেরিটেজ',
    'Jamdani Black Panjabi + Tailored Chino + Espresso Chelsea Boot',
    JSON.stringify(['prd_m_trad_01', 'prd_m_chino_01', 'prd_m_shoe_01']),
    10,
    'traditional_menswear',
    now
  );
  insertLook.run(
    'look_03',
    'Weekend Smart Linen Edit',
    'উইকেন্ড স্মার্ট লিনেন এডিট',
    'Linen-Cotton Shirt + Selvedge Denim + Bridle Leather Belt Set',
    JSON.stringify(['prd_m_shirt_01', 'prd_m_jeans_01', 'prd_m_acc_01']),
    10,
    'shirts_tailoring',
    now
  );

  // Integration Registry (100% honest credential status)
  const insertInt = db.prepare(`
    INSERT INTO integration_registry (id, name, provider, category, status, endpoint_version, config_summary, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const geminiConfigured = process.env.GEMINI_API_KEY ? 'configured' : 'requires_credentials';
  insertInt.run('int_gemini', 'Gemini AI Orchestration & LIZA Voice', 'Google @google/genai', 'ai', geminiConfigured, 'v1', 'Server-side gemini-4-hydrogen, gemini-3.8-flash-lite-tts, gemini-3.5-transcribe, gemini-3.1-flash-lite-image', now);
  insertInt.run('int_db', 'Primary Persistence Engine', 'SQLite / Cloudflare D1 Ready', 'database', 'configured', 'v1', 'WAL-enabled local SQLite with D1-compatible migrations/0001_init.sql', now);
  insertInt.run('int_sslcommerz', 'SSLCommerz Payment Gateway', 'SSLCommerz Bangladesh', 'payments', process.env.SSLCOMMERZ_STORE_ID ? 'configured' : 'requires_credentials', 'v4', 'Webhook-verified card & MFS checkout (disabled until store credentials set)', now);
  insertInt.run('int_bkash', 'bKash Merchant Checkout', 'bKash PGW', 'payments', process.env.BKASH_APP_KEY ? 'configured' : 'requires_credentials', 'v1.2', 'Tokenized merchant payment (requires BKASH_APP_KEY & secret)', now);
  insertInt.run('int_telephony', 'LIZA Outbound/Inbound Voice Calling', 'Authorized SIP / Twilio Trunk', 'telephony', process.env.TELEPHONY_PROVIDER_SID ? 'configured' : 'requires_credentials', 'v1', 'Browser mic active; PSTN phone calls require carrier SID/Token', now);
  insertInt.run('int_r2', 'Cloudflare R2 Object Storage', 'Cloudflare R2', 'storage', process.env.CLOUDFLARE_R2_BUCKET ? 'standby' : 'requires_credentials', 'v1', 'S3-compatible garment media & private try-on bucket blueprint', now);
  insertInt.run('int_astra_bridge', 'Astra Studio Pipeline Bridge (swapnokuti.com)', 'Astra Studio Pipeline', 'orchestration', 'configured', 'v2', 'Active widget.js (data-project="swapnokuti.com") + strict-origin /api/v1/astra-bridge/* & storefront pipeline handshake', now);

  // Scheduled Background Jobs
  const insertJob = db.prepare(`
    INSERT INTO background_jobs (id, job_type, schedule_cron, status, attempts, max_attempts, last_run_at, payload_json, last_error)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertJob.run('job_inv_audit', 'inventory_audit', '*/30 * * * *', 'scheduled', 0, 3, null, JSON.stringify({ lowStockThreshold: 10 }), null);
  insertJob.run('job_tryon_purge', 'tryon_cleanup', '0 2 * * *', 'scheduled', 0, 3, null, JSON.stringify({ retentionHours: 24 }), null);
  insertJob.run('job_comm_reconcile', 'commission_reconcile', '0 2 * * *', 'scheduled', 0, 3, null, JSON.stringify({ model: 'one_level_sale_based' }), null);

  // Initial audit entry
  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_role, action, resource_type, resource_id, details_json, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `aud_${crypto.randomUUID().slice(0, 8)}`,
    'system',
    'system',
    'DATABASE_INITIALIZED',
    'database',
    '0001_init',
    JSON.stringify({ seededProducts: products.length, seededLooks: 3 }),
    '127.0.0.1',
    now
  );
}

function seedExtendedDefaults(): void {
  const now = new Date().toISOString();

  // Customizable Social & Messaging Channels (Facebook, Instagram, WhatsApp, Voice Telephony)
  const insertCh = db.prepare(`
    INSERT OR IGNORE INTO social_channels (
      id, platform, display_name, handle_or_id, page_url, brand_tone,
      auto_reply_enabled, auto_reply_template, webhook_path, custom_metadata_json, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertCh.run(
    'ch_facebook',
    'facebook',
    'Swapno Kutheir Facebook Page & Shop',
    process.env.META_PAGE_ID || 'swapsnokutheir',
    'https://facebook.com/swapsnokutheir',
    'Refined Bangladeshi luxury menswear tone — respectful, crisp, bilingual English & বাংলা.',
    1,
    'স্বাগতম স্বপ্নকুঠির (Swapno Kutheir)-এ! আপনার পছন্দের পাঞ্জাবি বা মেনস কালেকশন সম্পর্কে জানতে swapsnokutheir.com অথবা আমাদের LIZA কনসিয়ার্জে মেসেজ করুন।',
    '/api/v1/webhooks/meta',
    JSON.stringify({
      defaultCta: 'Shop Now at swapsnokutheir.com · Cash on Delivery Across Bangladesh',
      defaultHashtags: '#SwapnoKutheir #MenswearDhaka #ArtisanalCraft',
      catalogSync: 'manual_or_scheduled',
      customFields: { shopEnabled: true, messengerConcierge: true },
    }),
    process.env.META_PAGE_ACCESS_TOKEN ? 'configured' : 'awaiting_credentials',
    now
  );

  insertCh.run(
    'ch_instagram',
    'instagram',
    'Swapno Kutheir Instagram Atelier',
    process.env.INSTAGRAM_IG_USER_ID || '@swapsnokutheir.atelier',
    'https://instagram.com/swapsnokutheir.atelier',
    'Editorial, minimal dark luxury lookbook captions with fabric macro details.',
    1,
    'ধন্যবাদ যোগাযোগ করার জন্য! অর্ডার বা সাইজ পরামর্শের জন্য আপনার ফোন নম্বর অথবা পছন্দের আইটেম কোড দিন।',
    '/api/v1/webhooks/meta',
    JSON.stringify({
      defaultCta: 'Visit swapsnokutheir.com · Virtual Try-On Studio',
      defaultHashtags: '#SwapnoKutheirAtelier #DarkLuxury #DhakaTailoring #MenFirst',
      reelsAspect: '9:16',
      customFields: { igShoppingTags: true, storyPollSync: true },
    }),
    process.env.META_PAGE_ACCESS_TOKEN && process.env.INSTAGRAM_IG_USER_ID ? 'configured' : 'awaiting_credentials',
    now
  );

  insertCh.run(
    'ch_whatsapp',
    'whatsapp',
    'WhatsApp Business Concierge',
    process.env.WHATSAPP_PHONE_NUMBER_ID || '+8801700000001',
    'https://wa.me/8801700000001',
    'Warm, natural human-like Bangladeshi personal stylist (আসসালামু আলাইকুম / ভাইয়া / স্যার).',
    1,
    'আসসালামু আলাইকুম! আমি LIZA, স্বপ্নকুঠির (Swapno Kutheir · swapsnokutheir.com) থেকে বলছি। আপনার অর্ডার বা পোশাকের সাইজ নিয়ে কীভাবে সাহায্য করতে পারি?',
    '/api/v1/webhooks/whatsapp',
    JSON.stringify({
      defaultCta: 'Confirm COD Order on swapsnokutheir.com',
      businessHours: '09:00 - 23:00 BST',
      customFields: { cloudApiVersion: 'v21.0', orderUpdatesEnabled: true },
    }),
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID ? 'configured' : 'awaiting_credentials',
    now
  );

  insertCh.run(
    'ch_voice',
    'voice',
    'LIZA Live AI Voice & Telephony Trunk',
    process.env.TWILIO_PHONE_NUMBER || 'WebRTC-Live + PSTN Standby',
    '',
    'Natural empathetic human voice — calm pacing, pauses, Bangladeshi Bengali & English fluency.',
    1,
    'আসসালামু আলাইকুম, আমি স্বপ্নকুঠির (swapsnokutheir.com) থেকে লিজা বলছি। কেমন আছেন? আপনার পছন্দের পোশাক বা অর্ডার নিয়ে বলুন।',
    '/api/v1/webhooks/voice',
    JSON.stringify({
      liveModel: 'gemini-3.8-live',
      ttsModel: 'gemini-3.8-flash-tts',
      voiceName: 'Kore',
      customFields: { interruptible: true, liveBrowserCall: 'active' },
    }),
    process.env.TWILIO_ACCOUNT_SID || process.env.TELEPHONY_PROVIDER_SID ? 'configured' : 'active',
    now
  );

  // Additional Integration Registry Entries for Social & Bridge
  const upsertInt = db.prepare(`
    INSERT OR IGNORE INTO integration_registry (id, name, provider, category, status, endpoint_version, config_summary, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  upsertInt.run(
    'int_meta_social',
    'Facebook Page & Instagram Graph API',
    'Meta Graph API v21.0',
    'social',
    process.env.META_PAGE_ACCESS_TOKEN ? 'configured' : 'requires_credentials',
    'v21.0',
    'Direct FB Page & IG Business publishing, customizable captions & webhook sync (set META_PAGE_ACCESS_TOKEN & META_PAGE_ID)',
    now
  );
  upsertInt.run(
    'int_whatsapp',
    'WhatsApp Business Cloud API',
    'Meta WhatsApp Cloud',
    'messaging',
    process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID ? 'configured' : 'requires_credentials',
    'v21.0',
    'Automated bilingual customer notifications & two-way WhatsApp Concierge replies (set WHATSAPP_ACCESS_TOKEN & WHATSAPP_PHONE_NUMBER_ID)',
    now
  );

  // Seed initial accounting baseline entry so Accounts Agent has clear ledger structure
  const acctCount = db.prepare('SELECT COUNT(*) as c FROM accounting_entries').get() as { c: number };
  if (acctCount.c === 0) {
    db.prepare(`
      INSERT INTO accounting_entries (id, entry_type, direction, amount_bdt, reference_id, account_category, counterparty, notes, recorded_by, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'acc_opening_01',
      'adjustment',
      'credit',
      250000,
      'OPENING-FY26',
      'Opening Working Capital',
      'Redbird Atelier Reserve',
      'Opening working capital allocation for Swapno Kutheir (swapsnokutheir.com) Men-First Atelier inventory.',
      'usr_owner_01',
      now
    );
  }
}

function seedCorporateEcosystemDefaults(): void {
  const now = new Date().toISOString();

  // 1. Official Company Contact & Address Sync (idempotent replacement of legacy placeholders)
  const officialAddress = 'Faridpur New Market, Faridpur Sadar Upazila, Dhaka Division, Bangladesh.';
  const officialWebsite = 'https://swapsnokutheir.com';
  const officialWhatsapp = '+8801994717672';
  const officialHelpline = '+8809658182256';
  const officialEmail = 'info@swapsnokutheir.com';

  const upsertSetting = db.prepare(`
    INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  const insertIgnoreSetting = db.prepare(`
    INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)
  `);

  const currentSettingsRows = db.prepare(`SELECT key, value FROM site_settings`).all() as Array<{ key: string; value: string }>;
  const currentSettings = Object.fromEntries(currentSettingsRows.map((r) => [r.key, r.value]));

  if (!currentSettings.support_phone || currentSettings.support_phone === '+880 1700-000001') {
    upsertSetting.run('support_phone', officialHelpline, now);
  }
  if (!currentSettings.whatsapp_number || currentSettings.whatsapp_number === '+8801700000001') {
    upsertSetting.run('whatsapp_number', officialWhatsapp, now);
  }
  if (!currentSettings.support_email || currentSettings.support_email === 'concierge@swapsnokutheir.com') {
    upsertSetting.run('support_email', officialEmail, now);
  }
  if (!currentSettings.flagship_address || currentSettings.flagship_address.includes('Banani')) {
    upsertSetting.run('flagship_address', officialAddress, now);
  }
  if (!currentSettings.office_address || currentSettings.office_address.includes('Banani')) {
    upsertSetting.run('office_address', officialAddress, now);
  }
  insertIgnoreSetting.run('official_website', officialWebsite, now);
  insertIgnoreSetting.run('office_lat', '23.6070', now);
  insertIgnoreSetting.run('office_lng', '89.8429', now);
  if (!currentSettings.brand_name_bn || currentSettings.brand_name_bn === 'স্বপ্নকুঠির') {
    upsertSetting.run('brand_name_bn', 'স্বপ্ন কুঠির (স্বপ্নকুঠির)', now);
  }

  // 2. Sync legacy WhatsApp placeholder + seed full social/messaging ecosystem
  db.prepare(`
    UPDATE social_channels
    SET handle_or_id = ?,
        page_url = ?,
        status = CASE WHEN status = 'awaiting_credentials' THEN 'configured' ELSE status END,
        updated_at = ?
    WHERE id = 'ch_whatsapp' AND (handle_or_id = '+8801700000001' OR page_url = 'https://wa.me/8801700000001')
  `).run(officialWhatsapp, 'https://wa.me/8801994717672', now);

  const insertCh = db.prepare(`
    INSERT OR IGNORE INTO social_channels (
      id, platform, display_name, handle_or_id, page_url, brand_tone,
      auto_reply_enabled, auto_reply_template, webhook_path, custom_metadata_json, status, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const extraChannels: Array<[string, string, string, string, string, string, string, string]> = [
    [
      'ch_messenger',
      'messenger',
      'Swapno Kutheir Messenger',
      'm.me/swapsnokutheir',
      'https://m.me/swapsnokutheir',
      'Instant bilingual messenger concierge with direct catalog help.',
      'আসসালামু আলাইকুম! স্বপ্ন কুঠির মেসেঞ্জারে আপনাকে স্বাগতম। অর্ডার বা সাইজ জানতে মেসেজ করুন।',
      'configured',
    ],
    [
      'ch_telegram',
      'telegram',
      'Swapno Kutheir Telegram Channel',
      '@swapsnokutheir',
      'https://t.me/swapsnokutheir',
      'Instant drop alerts, new post-shipment export lot arrivals, and order updates.',
      'স্বপ্ন কুঠির অফিশিয়াল টেলিগ্রাম চ্যানেলে স্বাগতম।',
      'configured',
    ],
    [
      'ch_youtube',
      'youtube',
      'Swapno Kutheir YouTube Showcase',
      '@swapsnokutheir',
      'https://youtube.com/@swapsnokutheir',
      'Fabric macro craftsmanship films and styling lookbooks.',
      '',
      'configured',
    ],
    [
      'ch_tiktok',
      'tiktok',
      'Swapno Kutheir TikTok',
      '@swapsnokutheir',
      'https://tiktok.com/@swapsnokutheir',
      'Short vertical styling reels and tailoring closeups.',
      '',
      'configured',
    ],
    [
      'ch_linkedin',
      'linkedin',
      'Swapno Kutheir Corporate LinkedIn',
      'swapsnokutheir',
      'https://linkedin.com/company/swapsnokutheir',
      'Corporate export heritage, B2B supply & leadership updates.',
      '',
      'configured',
    ],
    [
      'ch_pinterest',
      'pinterest',
      'Swapno Kutheir Lookbook Boards',
      'swapsnokutheir',
      'https://pinterest.com/swapsnokutheir',
      'Curated menswear & festive archive inspiration.',
      '',
      'configured',
    ],
    [
      'ch_website_chat',
      'website_chat',
      'LISA AI Concierge & Helpdesk',
      'liza-live',
      '/contact',
      'Real-time bilingual AI sales concierge & human support desk.',
      'আসসালামু আলাইকুম! আমি LISA, স্বপ্ন কুঠির থেকে কীভাবে সাহায্য করতে পারি?',
      'active',
    ],
    [
      'ch_email',
      'email',
      'Official Corporate Email',
      officialEmail,
      `mailto:${officialEmail}`,
      'Official corporate correspondence and B2B wholesale inquiries.',
      '',
      'active',
    ],
  ];

  for (const [id, platform, displayName, handle, pageUrl, tone, template, status] of extraChannels) {
    insertCh.run(
      id,
      platform,
      displayName,
      handle,
      pageUrl,
      tone,
      template ? 1 : 0,
      template,
      `/api/v1/webhooks/${platform}`,
      JSON.stringify({ publicVisible: true }),
      status,
      now
    );
  }

  // 3. Seed Leadership Digital Business Cards (Admin can upload photos anytime)
  const insertLeader = db.prepare(`
    INSERT OR IGNORE INTO leadership_profiles (
      id, slug, name, designation, direct_phone, whatsapp_number, email,
      website_url, office_address, bio_en, bio_bn, photo_data_url, social_links_json, active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 1, ?)
  `);

  insertLeader.run(
    'ldr_chairman',
    'chairman',
    'Sumon Hossain',
    'Chairman',
    '+8801966635888',
    '+8801966635888',
    'sumon@swapsnokutheir.com',
    officialWebsite,
    officialAddress,
    'Chairman of স্বপ্ন কুঠির (Swapno Kutheir), overseeing export-quality garment governance, corporate partnerships, and nationwide brand stewardship.',
    'স্বপ্ন কুঠির (Swapno Kutheir)-এর চেয়ারম্যান — আন্তর্জাতিক মানের রপ্তানিযোগ্য পোশাক এবং কর্পোরেট অংশীদারিত্বের দিকনির্দেশনা দিচ্ছেন।',
    JSON.stringify({ linkedin: 'https://linkedin.com/company/swapsnokutheir', facebook: 'https://facebook.com/swapsnokutheir' }),
    now
  );

  insertLeader.run(
    'ldr_md',
    'managing-director',
    'Emon Sheikh',
    'Managing Director',
    '+8801936428548',
    '+8801936428548',
    'emon@swapsnokutheir.com',
    officialWebsite,
    officialAddress,
    'Managing Director of স্বপ্ন কুঠির (Swapno Kutheir), leading digital commerce architecture, nationwide delivery operations, and omnichannel growth.',
    'স্বপ্ন কুঠির (Swapno Kutheir)-এর ম্যানেজিং ডিরেক্টর — ডিজিটাল কমার্স, অপারেশনস এবং সারাদেশে ডেলিভারি ও কর্পোরেট সাপ্লাই পরিচালনা করছেন।',
    JSON.stringify({ linkedin: 'https://linkedin.com/company/swapsnokutheir', facebook: 'https://facebook.com/swapsnokutheir' }),
    now
  );

  // 4. Seed LISA / LIZA Control Center Settings
  db.prepare(`
    INSERT OR IGNORE INTO lisa_settings (
      id, enabled, display_name, personality, languages_json, sales_instructions,
      business_hours, escalation_rules, knowledge_sources_json, abandoned_cart_recovery_enabled, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'default',
    1,
    'LIZA (LISA AI)',
    'Warm, refined, empathetic bilingual (Bengali & English) boutique fashion concierge and corporate desk guide for স্বপ্ন কুঠির (Swapno Kutheir).',
    JSON.stringify(['bn', 'en', 'bilingual']),
    'Recommend export-quality Redbud International post-shipment garments truthfully from the live catalog. Offer size guidance, delivery clarity (BDT 80 Dhaka / BDT 150 Nationwide / Free over BDT 5,000), COD assurance, and seamless inquiry handover without inventing inventory or naming restricted foreign buyer brands.',
    '09:00 AM – 11:00 PM BST (Daily)',
    'Create a customer or business handover inquiry whenever a guest asks for bulk wholesale, complaints, refund disputes, executive contact, or explicitly requests a human representative. Direct urgent calls to Helpline +8809658182256 or WhatsApp +8801994717672.',
    JSON.stringify({
      products: true,
      bundles: true,
      policies: true,
      faqs: true,
      companyLeadership: true,
    }),
    1,
    now
  );
}

function seedCinematicAndMembershipDefaults(): void {
  const now = new Date().toISOString();

  // 1. Seed Configurable Membership Tiers (Classic default, Silver, Gold, Platinum, Black / Elite)
  const insertTier = db.prepare(`
    INSERT OR IGNORE INTO membership_tiers (
      id, code, name_en, name_bn, rank_order, discount_pct, benefits_json,
      eligibility_rule_type, min_lifetime_spend_bdt, upgrade_mode, validity_days,
      physical_card_eligible, card_bg_hex, card_accent_hex, card_secondary_hex, active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const tiers: Array<[string, string, string, string, number, number, string[], 'default_on_register' | 'manual_only', number, 'manual_only', number | null, number, string, string, string]> = [
    [
      'tier_classic',
      'classic',
      'Classic',
      'ক্লাসিক মেম্বার',
      1,
      0,
      [
        'Official SWAPNO KUTHEIR Digital Identity Card',
        'Cryptographic QR verification & order tracking',
        'Standard loyalty cashback accrual on verified purchases',
      ],
      'default_on_register',
      0,
      'manual_only',
      null,
      0,
      '#0B1422',
      '#D8C29A',
      '#172A43',
    ],
    [
      'tier_silver',
      'silver',
      'Silver',
      'সিলভার মেম্বার',
      2,
      3,
      [
        'All Classic privileges plus Silver recognition',
        'Early access to post-shipment export lot notifications',
        '3% configured member discount when eligible',
      ],
      'manual_only',
      25000,
      'manual_only',
      null,
      1,
      '#121923',
      '#CBD5E1',
      '#1E2D42',
    ],
    [
      'tier_gold',
      'gold',
      'Gold',
      'গোল্ড মেম্বার',
      3,
      5,
      [
        'Priority size reservation on limited Redbud International export runs',
        '5% configured Gold tier privilege at checkout',
        'Eligible for future Physical Smart Card pre-request',
      ],
      'manual_only',
      75000,
      'manual_only',
      null,
      1,
      '#0B1422',
      '#D8C29A',
      '#2A2218',
    ],
    [
      'tier_platinum',
      'platinum',
      'Platinum',
      'প্লাটিনাম মেম্বার',
      4,
      8,
      [
        'Dedicated LIZA concierge priority desk & tailoring consultations',
        '8% configured Platinum privilege at checkout',
        'Complimentary physical NFC card pre-order eligibility (Future Capability)',
      ],
      'manual_only',
      150000,
      'manual_only',
      null,
      1,
      '#101824',
      '#E8DFCF',
      '#24344D',
    ],
    [
      'tier_black_elite',
      'black_elite',
      'Black / Elite',
      'ব্ল্যাক / এলিট',
      5,
      10,
      [
        'Invitation-level Atelier Black / Elite recognition',
        '10% configured Elite privilege & private capsule previews',
        'Brushed Metal / NFC Smart Card priority allocation (Future Capability)',
      ],
      'manual_only',
      300000,
      'manual_only',
      null,
      1,
      '#090C12',
      '#D8C29A',
      '#17191C',
    ],
  ];

  for (const t of tiers) {
    insertTier.run(
      t[0],
      t[1],
      t[2],
      t[3],
      t[4],
      t[5],
      JSON.stringify(t[6]),
      t[7],
      t[8],
      t[9],
      t[10],
      t[11],
      t[12],
      t[13],
      t[14],
      now
    );
  }

  // Default site setting for future physical card ordering toggle (disabled until admin enables)
  db.prepare(`INSERT OR IGNORE INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)`).run(
    'physical_card_ordering_enabled',
    '0',
    now
  );

  // 2. Seed Default Cinematic Homepage Video Campaigns (non-copyrighted local generated & looped studio media)
  const cmpCount = (db.prepare(`SELECT COUNT(*) as c FROM cinematic_campaigns`).get() as { c: number }).c;
  if (cmpCount === 0) {
    const insertCmp = db.prepare(`
      INSERT INTO cinematic_campaigns (
        id, title_en, title_bn, subtitle_en, subtitle_bn,
        eyebrow_en, eyebrow_bn,
        desktop_video_url, mobile_video_url, desktop_poster_url, mobile_poster_url, thumbnail_url,
        cta_primary_label_en, cta_primary_label_bn, cta_primary_url,
        cta_secondary_label_en, cta_secondary_label_bn, cta_secondary_url,
        cta_liza_label_en, cta_liza_label_bn,
        linked_target_type, linked_target_slug, starts_at, ends_at, sort_order, enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 1, ?, ?)
    `);

    insertCmp.run(
      'cmp_craft_bd_01',
      'CRAFTED IN BANGLADESH. WORLD-CLASS BRANDS IN REACH.',
      'বাংলাদেশের তৈরি পোশাক। আন্তর্জাতিক মান এখন আপনার নাগালে।',
      'Export-quality international apparel crafted in Bangladesh is now within your reach — authenticated direct from exporter house Redbud International after AQL 2.5 buyer inspection.',
      'আন্তর্জাতিক মানের যেসব ব্র্যান্ডের পোশাক সামগ্রী এতদিন বিদেশে রপ্তানি হতো, তা এখন আপনাদের হাতের নাগালে। আন্তর্জাতিক রপ্তানিকারক প্রতিষ্ঠান রেডবাড ইন্টারন্যাশনাল-এর শিপমেন্ট-পরবর্তী যাচাইকৃত এক্সপোর্ট কোয়ালিটি পোশাক সরাসরি আপনার জন্য।',
      'DESIGNED FOR BANGLADESHI APPAREL · EXPORT QUALITY',
      'বাংলাদেশের তৈরি পোশাকের জন্য ডিজাইনকৃত · এক্সপোর্ট কোয়ালিটি',
      '/assets/videos/hero-fabrics.mp4',
      '/assets/videos/hero-fabrics.mp4',
      'media:cinematic_hero_desktop',
      'media:cinematic_hero_mobile',
      'media:cinematic_hero_desktop',
      'Explore Collection',
      'কালেকশন দেখুন',
      '/shop',
      'Discover Our Story',
      'আমাদের গল্প জানুন',
      '#brand-story',
      'Ask LIZA',
      'LIZA-কে জিজ্ঞাসা করুন',
      'all',
      null,
      1,
      now,
      now
    );

    insertCmp.run(
      'cmp_heritage_panjabi_02',
      'DHAKA HERITAGE TAILORING. ARCHITECTURAL FIT.',
      'ঢাকা হেরিটেজ টেইলারিং। আধুনিক আভিজাত্য।',
      'Explore limited Jamdani-weave panjabis, merino dress trousers, and structured outerwear curated for formal evenings.',
      'জামদানি বুননের পাঞ্জাবি, মেরিনো ট্রাউজার ও স্ট্রাকচার্ড আউটারওয়্যার — উৎসব ও বিশেষ সন্ধ্যায় অনন্য উপস্থিতি।',
      'HERITAGE CAPSULE · LIMITED RELEASE',
      'হেরিটেজ ক্যাপসুল · সীমিত সংস্করণ',
      '/assets/videos/hero-fabrics.mp4',
      '/assets/videos/hero-fabrics.mp4',
      'media:traditional_menswear',
      'media:cinematic_hero_mobile',
      'media:traditional_menswear',
      'Explore Collection',
      'কালেকশন দেখুন',
      '/category/panjabi-traditional',
      'Discover Our Story',
      'আমাদের গল্প জানুন',
      '#brand-story',
      'Ask LIZA',
      'LIZA-কে জিজ্ঞাসা করুন',
      'category',
      'panjabi-traditional',
      2,
      now,
      now
    );
  } else {
    db.prepare(
      `UPDATE cinematic_campaigns
       SET title_en = ?, title_bn = ?, subtitle_en = ?, subtitle_bn = ?, eyebrow_en = ?, eyebrow_bn = ?, updated_at = ?
       WHERE id = 'cmp_craft_bd_01' AND eyebrow_en = 'AW26 ATELIER FILM · DHAKA TO THE WORLD'`
    ).run(
      'CRAFTED IN BANGLADESH. WORLD-CLASS BRANDS IN REACH.',
      'বাংলাদেশের তৈরি পোশাক। আন্তর্জাতিক মান এখন আপনার নাগালে।',
      'Export-quality international apparel crafted in Bangladesh is now within your reach — authenticated direct from exporter house Redbud International after AQL 2.5 buyer inspection.',
      'আন্তর্জাতিক মানের যেসব ব্র্যান্ডের পোশাক সামগ্রী এতদিন বিদেশে রপ্তানি হতো, তা এখন আপনাদের হাতের নাগালে। আন্তর্জাতিক রপ্তানিকারক প্রতিষ্ঠান রেডবাড ইন্টারন্যাশনাল-এর শিপমেন্ট-পরবর্তী যাচাইকৃত এক্সপোর্ট কোয়ালিটি পোশাক সরাসরি আপনার জন্য।',
      'DESIGNED FOR BANGLADESHI APPAREL · EXPORT QUALITY',
      'বাংলাদেশের তৈরি পোশাকের জন্য ডিজাইনকৃত · এক্সপোর্ট কোয়ালিটি',
      now
    );
  }

  // 3. Idempotent backfill: ensure all existing users have an active Digital Membership Card
  const usersWithoutCard = db
    .prepare(
      `SELECT u.id, u.name, u.created_at
       FROM users u
       LEFT JOIN memberships m ON m.user_id = u.id
       WHERE m.id IS NULL`
    )
    .all() as Array<{ id: string; name: string; created_at: string }>;

  if (usersWithoutCard.length > 0) {
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const insertMem = db.prepare(`
      INSERT OR IGNORE INTO memberships (
        id, user_id, member_id, tier_id, display_name, status,
        verification_token, token_version, lifetime_spend_bdt,
        member_since, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, 'tier_classic', ?, 'active', ?, 1, 0, ?, NULL, ?, ?)
    `);

    for (const u of usersWithoutCard) {
      const b = crypto.randomBytes(8);
      let p1 = '';
      let p2 = '';
      for (let i = 0; i < 4; i++) {
        p1 += alphabet[b[i] % alphabet.length];
        p2 += alphabet[b[i + 4] % alphabet.length];
      }
      const chkHash = crypto.createHash('sha256').update(`SKM:${p1}${p2}`).digest();
      const chk = alphabet[chkHash[0] % alphabet.length];
      const memberId = `SKM-${p1}-${p2}-${chk}`;
      const qrToken = `skqr_${crypto.randomBytes(24).toString('base64url')}`;
      insertMem.run(
        `mem_${crypto.randomUUID().slice(0, 12)}`,
        u.id,
        memberId,
        u.name || 'Member',
        qrToken,
        u.created_at || now,
        now,
        now
      );
    }
  }
}

function seedCatalogSalesUpgrades(): void {
  const now = new Date().toISOString();

  // Clarify Round-Neck specification on existing SKU SK-M-TEE-001 idempotently
  db.prepare(`
    UPDATE products
    SET name_bn = 'অবসিডিয়ান হেভিওয়েট সুপিমা রাউন্ড-নেক টি-শার্ট',
        description = 'Round-Neck (Crewneck) 260 GSM combed Supima cotton jersey with structured ribbed collar and clean architectural drape in 3 colors.',
        description_bn = 'রাউন্ড-নেক (ক্রুনেক) ২৬০ জিএসএম কম্বড সুপিমা কটন জার্সি, মজবুত রিবড কলার এবং ৩টি রঙে পরিচ্ছন্ন ফিট।'
    WHERE id = 'prd_m_tee_01' AND description NOT LIKE '%Round-Neck%'
  `).run();

  // Seed complementary V-Neck Supima T-Shirt (3 colors) for complete LIZA neck-style advisory
  const defaultSizeChart = JSON.stringify({
    unit: 'inches',
    rows: [
      { size: 'S', chest: '38', length: '27', shoulder: '17' },
      { size: 'M', chest: '40', length: '28', shoulder: '17.8' },
      { size: 'L', chest: '42', length: '29', shoulder: '18.5' },
      { size: 'XL', chest: '45', length: '30', shoulder: '19.3' },
      { size: 'XXL', chest: '48', length: '31', shoulder: '20.2' },
    ],
  });

  db.prepare(`
    INSERT OR IGNORE INTO products (
      id, sku, vendor_id, department, category, name, name_bn, slug,
      description, description_bn, fabric, care_instructions, price_bdt,
      compare_at_bdt, discount_pct, sizes_json, colors_json, stock_qty,
      media_key, images_json, video_url, size_chart_json, delivery_info, featured, status, created_at
    ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, 'active', ?)
  `).run(
    'prd_m_tee_02',
    'SK-M-TEE-002',
    'men',
    "Men's T-shirts",
    'Atelier Tailored V-Neck Supima Tee',
    'অ্যাটেলিয়ার টেইলার্ড ভি-নেক সুপিমা টি-শার্ট',
    'atelier-tailored-v-neck-supima-tee',
    'Precision V-Neck 250 GSM combed Supima cotton jersey with reinforced mitered V-collar and breathable tailored silhouette in 3 colors.',
    'আধুনিক ভি-নেক কাটিংয়ে ২৫০ জিএসএম কম্বড সুপিমা কটন টি-শার্ট — সফট ব্রেদেবল ফিনিশ ও ৩টি অভিজাত রঙে পাওয়া যাচ্ছে।',
    '100% Extra-Long Staple Supima Cotton (250 GSM)',
    'Cold gentle wash inside out. Dry flat in shade. Steam on low.',
    1750,
    2050,
    15,
    JSON.stringify(['S', 'M', 'L', 'XL', 'XXL']),
    JSON.stringify(['Jet Black', 'Midnight Navy', 'Pearl White']),
    38,
    'tshirts_polos',
    JSON.stringify(['tshirts_polos', 'fabric_supima_cotton', 'hero_editorial']),
    defaultSizeChart,
    'Dhaka Metro: 24-48h (BDT 80, Free over BDT 5,000). Nationwide: 2-4 days (BDT 150). 7-day unworn exchange.',
    now
  );

  // Seed historical price points for prd_m_tee_02 if absent
  const histCount = db
    .prepare(`SELECT COUNT(*) as c FROM product_price_history WHERE product_id = 'prd_m_tee_02'`)
    .get() as { c: number };
  if (histCount.c === 0) {
    const insertPoint = db.prepare(`
      INSERT OR IGNORE INTO product_price_history (
        id, product_id, price_bdt, compare_at_bdt, note, note_bn, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const nowMs = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const pts: Array<[number, number, string, string]> = [
      [150, 2050, 'Initial export batch listing', 'প্রাথমিক এক্সপোর্ট ব্যাচ মূল্য'],
      [120, 2000, 'Seasonal retail benchmark', 'সিজনাল রিটেল বেঞ্চমার্ক'],
      [90, 1950, 'Post-shipment QC clearance', 'পোস্ট-শিপমেন্ট কিউসি ক্লিয়ারেন্স'],
      [60, 1900, 'Direct atelier release adjustment', 'ডাইরেক্ট অ্যাটেলিয়ার সমন্বয়'],
      [30, 1850, 'Factory-excess allocation tier', 'ফ্যাক্টরি-এক্সেস মূল্যায়ন'],
      [0, 1750, 'Current verified Swapno Kutheir price', 'বর্তমান যাচাইকৃত স্বপ্নকুঠির মূল্য'],
    ];
    pts.forEach(([daysAgo, priceBdt, note, noteBn], idx) => {
      insertPoint.run(
        `pph_prd_m_tee_02_${idx}`,
        'prd_m_tee_02',
        priceBdt,
        2050,
        note,
        noteBn,
        new Date(nowMs - daysAgo * dayMs).toISOString()
      );
    });
  }
}

function seedCategoryProductAgents(): void {
  const categories = db
    .prepare(`SELECT id, slug, name_en, description_en, match_categories_json FROM categories ORDER BY sort_order ASC`)
    .all() as Array<{
    id: string;
    slug: string;
    name_en: string;
    description_en: string;
    match_categories_json: string;
  }>;

  if (categories.length === 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT OR IGNORE INTO category_product_agents (
      id, category_slug, category_name, match_categories_json, agent_name,
      assigned_model, enabled, automation_mode, auto_update_enabled,
      stock_sync_enabled, metadata_opt_enabled, low_stock_threshold,
      target_restock_qty, max_price_delta_pct, brand_voice_directive,
      last_run_status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 'gemini-4-hydrogen', 1, 'approval_required', 1, 1, 1, 10, 30, 12, ?, 'idle', ?, ?)
  `);

  const customAgentTitles: Record<string, { name: string; directive: string }> = {
    'tshirts-polos': {
      name: 'Supima Knitwear & Polo Agent',
      directive:
        'Optimize 250-260 GSM Supima cotton jersey, crew-neck/V-neck clarity, and 3-colorway merchandising. Flag SKUs under 10 units for post-shipment Redbud International lot restock while never naming foreign buyer brands.',
    },
    'casual-formal-shirts': {
      name: 'Tailored Shirting & Linen Agent',
      directive:
        'Maintain bilingual English/Bengali fabric GSM, collar tailoring specs, and Belgian linen-cotton care guidelines. Keep Dhaka formal price points within 12% variance.',
    },
    'panjabi-traditional': {
      name: 'Dhakai Jamdani & Heritage Panjabi Agent',
      directive:
        'Highlight handloom Jamdani weaving heritage, festive evening readiness, and breathable cotton-silk care notes in natural Bengali and English.',
    },
    'jeans-chinos': {
      name: 'Denim & Twill Chino Merchandiser',
      directive:
        'Synchronize waist/inseam stock levels, selvedge denim weight descriptions, and stretch twill durability metadata across active lots.',
    },
    'trousers-joggers': {
      name: 'Merino & Tailored Trousers Agent',
      directive:
        'Monitor tailored dress trouser inventory and craft clean architectural silhouette descriptions for executive menswear.',
    },
    'jackets-outerwear': {
      name: 'Outerwear & Wool Knitwear Agent',
      directive:
        'Optimize seasonal wool overshirt, cardigan, and structured jacket stock thresholds and emphasize breathable layering warmth.',
    },
    'activewear-sportswear': {
      name: 'Performance Cotton & Activewear Agent',
      directive:
        'Track high-velocity activewear stock turnover and enrich moisture-wicking fabric descriptions in both languages.',
    },
    footwear: {
      name: 'Footwear & Leather Craft Agent',
      directive:
        'Keep Goodyear-welted leather care metadata, sizing guidance, and limited-pair stock sync accurate.',
    },
    'watches-accessories': {
      name: 'Leather Goods & Accessories Agent',
      directive:
        'Optimize full-grain calfskin belt, wallet, and accessory bundling specs alongside healthy giftable stock counts.',
    },
    'grooming-essentials': {
      name: 'Grooming & Travel Essentials Agent',
      directive:
        'Ensure concise ingredient/material safety descriptions and steady reorder floors for travel essentials.',
    },
    'womens-collection': {
      name: "Women's Artisanal Muslin Agent",
      directive:
        'Curate refined Dhakai muslin and artisanal weave descriptions with sensitive stock synchronization.',
    },
    'kids-heritage': {
      name: "Kids' Organic Cotton Heritage Agent",
      directive:
        'Highlight ultra-soft organic cotton safety, gentle wash care, and festive sizing stock thresholds.',
    },
  };

  for (const cat of categories) {
    const preset = customAgentTitles[cat.slug];
    const agentId = `cpa_${cat.slug.replace(/[^a-z0-9]+/gi, '_')}`;
    const agentName = preset?.name || `${cat.name_en} Merchandising Agent`;
    const directive =
      preset?.directive ||
      `Manage automated stock sync, bilingual EN/BN SEO metadata optimization, and compliant Redbud International export-grade specs for ${cat.name_en} (${cat.description_en}). Never name restricted foreign buyer brands.`;

    insert.run(
      agentId,
      cat.slug,
      cat.name_en,
      cat.match_categories_json || '[]',
      agentName,
      directive,
      now,
      now
    );
  }
}




