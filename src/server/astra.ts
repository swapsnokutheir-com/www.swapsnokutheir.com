import crypto from 'node:crypto';
import { db } from './db.ts';
import type { AstraStructuredPlan } from './gemini.ts';
import { logAudit } from './auth.ts';

export const ASTRA_AGENT_HIERARCHY = [
  { id: 'astra', name: 'ASTRA MAIN AGENT', role: 'Private Central Ecosystem Orchestrator, Owner Governance & Bridge Router', parent: null, sector: 'Core Control' },
  { id: 'liza', name: 'LIZA Live Voice & Customer Concierge', role: 'Human-like live EN/BN real-time voice & styling concierge (gemini-3.8-live)', parent: 'astra', sector: 'Live Voice CX' },
  { id: 'coding', name: 'Website Coding & Architecture Agent', role: 'Full-stack TypeScript/React UI audits, API routes, SQLite schema safety & performance engineering', parent: 'astra', sector: 'Engineering & Code' },
  { id: 'media_ads', name: 'Video, Image & Ad Creative Studio Agent', role: 'Promotional imagery, short video reels & campaign ad copy (preserves homepage hero fabric video)', parent: 'astra', sector: 'Video & Ads' },
  { id: 'content', name: 'Content Generation Studio Agent', role: 'Bilingual EN/BN product stories, Meta captions, Reels hooks & creative briefs', parent: 'astra', sector: 'Content Studio' },
  { id: 'finance', name: 'Payment, Ledger & Accounting Agent', role: 'Double-entry ledger, P&L reconciliation, COD vs SSLCommerz/bKash/Nagad & settlement auditing', parent: 'astra', sector: 'Accounts & Payment' },
  { id: 'voice_ops', name: 'Voice & Phone Call Center Agent', role: 'Inbound/outbound AI phone calls, TwiML scripts & SIP/Twilio call disposition', parent: 'astra', sector: 'Voice & Telephony' },
  { id: 'whatsapp', name: 'WhatsApp & Messaging Agent', role: 'WhatsApp Business Cloud API notifications, customer support & broadcast flows', parent: 'astra', sector: 'WhatsApp' },
  { id: 'social', name: 'Social Media & Meta Channel Agent', role: 'Customizable Facebook Page, Instagram Business & future social channel publishing', parent: 'astra', sector: 'Social Media' },
  { id: 'ecommerce', name: 'E-commerce Conversion Agent', role: 'Storefront conversion, bundle pairing & checkout funnel oversight', parent: 'astra', sector: 'Commerce' },
  { id: 'catalogue', name: 'Product Catalogue Agent', role: 'SKU onboarding, Redbud International export-lot specs, Bengali/English copy & merchandising', parent: 'astra', sector: 'Catalogue' },
  { id: 'inventory', name: 'Inventory Agent', role: 'Low-stock detection, size-level threshold alerts & restock planning', parent: 'astra', sector: 'Inventory' },
  { id: 'orders', name: 'Order Management Agent', role: 'COD verification, fulfillment tracking & return eligibility', parent: 'astra', sector: 'Fulfillment' },
  { id: 'marketing', name: 'Marketing & Lookbook Agent', role: 'Editorial campaigns, Complete-the-Look bundles & seasonal drops', parent: 'astra', sector: 'Campaigns' },
  { id: 'affiliate', name: 'Affiliate Management Agent', role: 'Single-level referral attribution & payout verification', parent: 'astra', sector: 'Affiliates' },
  { id: 'vendor', name: 'Vendor Management Agent', role: 'Seller KYC review, commission rules & tenant isolation checks', parent: 'astra', sector: 'Vendors' },
  { id: 'support', name: 'Customer Support Agent', role: 'Escalations, exchange tickets & delivery SLA resolution', parent: 'astra', sector: 'Support' },
  { id: 'security', name: 'Security & Audit Agent', role: 'RBAC monitoring, MFA checks, rate-limit, private bridge & audit log analysis', parent: 'astra', sector: 'Security' },
  { id: 'cloud', name: 'Cloud Operations & Bridge Agent', role: 'SQLite WAL / Firestore health, background jobs & private Astra-Gravity external uplink', parent: 'astra', sector: 'Infrastructure' },
];

export interface AgentLearningEntry {
  id: string;
  agent_id: string;
  topic: string;
  observation: string;
  proactive_suggestion: string;
  source_event: string;
  confidence: number;
  created_at: string;
}

export function recordAgentLearning(params: {
  agentId: string;
  topic: string;
  observation: string;
  proactiveSuggestion: string;
  sourceEvent?: string;
  confidence?: number;
}): AgentLearningEntry {
  const id = `lrn_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const confidence = Math.max(0.1, Math.min(1, Number(params.confidence ?? 0.88)));
  const entry: AgentLearningEntry = {
    id,
    agent_id: params.agentId.slice(0, 60),
    topic: params.topic.trim().slice(0, 140),
    observation: params.observation.trim().slice(0, 600),
    proactive_suggestion: params.proactiveSuggestion.trim().slice(0, 600),
    source_event: (params.sourceEvent || 'interaction').slice(0, 80),
    confidence,
    created_at: now,
  };
  db.prepare(`
    INSERT INTO agent_learnings (id, agent_id, topic, observation, proactive_suggestion, source_event, confidence, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    entry.id,
    entry.agent_id,
    entry.topic,
    entry.observation,
    entry.proactive_suggestion,
    entry.source_event,
    entry.confidence,
    entry.created_at
  );
  return entry;
}

export function getRecentAgentLearnings(agentId?: string, limit = 12): AgentLearningEntry[] {
  const safeLimit = Math.max(1, Math.min(50, Number(limit || 12)));
  if (agentId) {
    return db
      .prepare(
        `SELECT * FROM agent_learnings WHERE agent_id = ? OR agent_id = 'astra' ORDER BY created_at DESC LIMIT ?`
      )
      .all(agentId, safeLimit) as AgentLearningEntry[];
  }
  return db
    .prepare(`SELECT * FROM agent_learnings ORDER BY created_at DESC LIMIT ?`)
    .all(safeLimit) as AgentLearningEntry[];
}

export function executeAstraPlanBackend(
  planId: string,
  plan: AstraStructuredPlan,
  actorId: string,
  actorRole: string
): Record<string, unknown> {
  let result: Record<string, unknown> = {};
  const now = new Date().toISOString();

  switch (plan.actionType) {
    case 'ANALYZE_LOW_STOCK': {
      const threshold = plan.proposedParameters.threshold ?? 15;
      const items = db
        .prepare(
          `SELECT id, sku, name, category, stock_qty, price_bdt FROM products WHERE status = 'active' AND stock_qty <= ? ORDER BY stock_qty ASC`
        )
        .all(threshold);
      result = {
        verified: true,
        threshold,
        lowStockCount: items.length,
        items,
      };
      break;
    }

    case 'ANALYZE_SALES_REPORT':
    case 'PREPARE_ACCOUNTING_LEDGER': {
      const summary = db
        .prepare(
          `SELECT COUNT(*) as orderCount,
                  COALESCE(SUM(subtotal_bdt), 0) as subtotalBdt,
                  COALESCE(SUM(total_bdt), 0) as grossRevenueBdt,
                  COALESCE(SUM(discount_bdt), 0) as totalDiscountsBdt,
                  COALESCE(SUM(delivery_fee_bdt), 0) as totalDeliveryBdt
           FROM orders WHERE order_status != 'cancelled'`
        )
        .get() as Record<string, number>;
      const ledger = db
        .prepare(
          `SELECT
            COALESCE(SUM(CASE WHEN direction = 'credit' THEN amount_bdt ELSE 0 END), 0) as ledgerCreditsBdt,
            COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount_bdt ELSE 0 END), 0) as ledgerDebitsBdt
           FROM accounting_entries`
        )
        .get() as { ledgerCreditsBdt: number; ledgerDebitsBdt: number };
      const topProducts = db
        .prepare(`SELECT sku, name, category, price_bdt, stock_qty FROM products ORDER BY featured DESC, stock_qty ASC LIMIT 5`)
        .all();
      result = {
        verified: true,
        summary,
        ledger,
        netLedgerPositionBdt: ledger.ledgerCreditsBdt - ledger.ledgerDebitsBdt,
        highlightedCatalogue: topProducts,
      };
      break;
    }

    case 'GENERATE_CONTENT_DRAFT': {
      const channel = (plan.proposedParameters.channel || 'facebook').toLowerCase();
      const title = plan.proposedParameters.campaignTitle || `Swapno Kutheir ${channel.toUpperCase()} Showcase`;
      const caption =
        plan.proposedParameters.messageText ||
        `${plan.intentSummary}\n\nExplore precision Dhaka tailoring and Supima cotton essentials on swapsnokutheir.com.`;
      const draftId = `cnt_${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO content_drafts (id, channel, product_id, lang, title, caption, hashtags, cta, visual_brief, status, created_by, created_at)
        VALUES (?, ?, NULL, 'bilingual', ?, ?, '#SwapnoKutheir #MenswearDhaka', 'Order now on swapsnokutheir.com with Cash on Delivery across Bangladesh', 'Moody charcoal lighting garment showcase', 'draft', ?, ?)
      `).run(draftId, channel, title, caption, actorId, now);
      result = {
        verified: true,
        draftId,
        channel,
        title,
        status: 'draft',
      };
      break;
    }

    case 'DRAFT_WHATSAPP_OUTREACH': {
      const phone = plan.proposedParameters.recipientPhone || '+8801700000001';
      const msg = plan.proposedParameters.messageText || plan.intentSummary;
      const commId = `com_${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO communication_logs (
          id, channel, direction, recipient_or_sender, customer_name, order_number,
          lang, message_or_script, agent_id, provider_status, provider_message_sid, created_by, created_at
        ) VALUES (?, 'whatsapp', 'outbound', ?, 'VIP List', NULL, 'bn', ?, 'whatsapp', 'queued_awaiting_provider', NULL, ?, ?)
      `).run(commId, phone, msg, actorId, now);
      result = {
        verified: true,
        communicationId: commId,
        channel: 'whatsapp',
        providerStatus: process.env.WHATSAPP_ACCESS_TOKEN ? 'ready_for_dispatch' : 'queued_awaiting_provider',
      };
      break;
    }

    case 'SCHEDULE_VOICE_CALL': {
      const phone = plan.proposedParameters.recipientPhone || '+8801700000001';
      const script = plan.proposedParameters.messageText || plan.intentSummary;
      const commId = `com_${crypto.randomUUID().slice(0, 8)}`;
      db.prepare(`
        INSERT INTO communication_logs (
          id, channel, direction, recipient_or_sender, customer_name, order_number,
          lang, message_or_script, agent_id, provider_status, provider_message_sid, created_by, created_at
        ) VALUES (?, 'voice_call', 'outbound', ?, 'Customer Callback', NULL, 'bn', ?, 'voice_ops', 'queued_awaiting_provider', NULL, ?, ?)
      `).run(commId, phone, script, actorId, now);
      result = {
        verified: true,
        communicationId: commId,
        channel: 'voice_call',
        providerStatus: process.env.TWILIO_ACCOUNT_SID ? 'ready_for_dispatch' : 'queued_awaiting_provider',
      };
      break;
    }

    case 'LIST_PENDING_VENDORS': {
      const pendingVendors = db
        .prepare(`SELECT id, business_name, trade_license, district, status, selling_active, settlement_active, created_at FROM vendors ORDER BY created_at DESC`)
        .all();
      result = {
        verified: true,
        vendors: pendingVendors,
        note: 'Selling & financial settlements remain disabled until individual owner approval.',
      };
      break;
    }

    case 'DRAFT_PROMO_CAMPAIGN': {
      const title = plan.proposedParameters.campaignTitle || 'Dhaka Monochrome Edit';
      const discount = Math.min(25, Math.max(5, plan.proposedParameters.discountPct ?? 10));
      const bundleId = `look_${crypto.randomUUID().slice(0, 6)}`;
      const sampleProds = db.prepare(`SELECT id FROM products WHERE department = 'men' AND status = 'active' LIMIT 3`).all() as { id: string }[];
      db.prepare(
        `INSERT INTO look_bundles (id, title, title_bn, subtitle, product_ids_json, bundle_discount_pct, media_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        bundleId,
        title,
        `${title} (ক্যাম্পেইন)`,
        'Curated by Astra Marketing Agent following owner approval',
        JSON.stringify(sampleProds.map((p) => p.id)),
        discount,
        'hero_editorial',
        now
      );
      result = {
        verified: true,
        createdLookBundleId: bundleId,
        title,
        bundleDiscountPct: discount,
      };
      break;
    }

    case 'CREATE_PRODUCT_DRAFT': {
      const prodName = plan.proposedParameters.productName || 'Atelier Structured Merino Tee';
      const category = plan.proposedParameters.category || "Men's T-shirts";
      const priceBdt = Math.max(850, plan.proposedParameters.priceBdt ?? 2200);
      const id = `prd_${crypto.randomUUID().slice(0, 8)}`;
      const sku = `SK-M-${Math.floor(100 + Math.random() * 899)}`;
      const slug = `${prodName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${sku.toLowerCase()}`;
      db.prepare(`
        INSERT INTO products (
          id, sku, vendor_id, department, category, name, name_bn, slug,
          description, description_bn, fabric, care_instructions, price_bdt,
          compare_at_bdt, discount_pct, sizes_json, colors_json, stock_qty,
          media_key, images_json, video_url, size_chart_json, delivery_info, featured, status, created_at
        ) VALUES (?, ?, NULL, 'men', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, ?, ?, 15, 'tshirts_polos', '["tshirts_polos"]', NULL, ?, ?, 0, 'draft', ?)
      `).run(
        id,
        sku,
        category,
        prodName,
        `${prodName} (ড্রাফট)`,
        slug,
        'Drafted via Astra Product Catalogue Agent awaiting final publish toggle.',
        'অ্যাস্ট্রা ক্যাটালগ এজেন্ট দ্বারা প্রস্তুতকৃত ড্রাফট।',
        '100% Combed Cotton Atelier Weave',
        'Cold gentle wash.',
        priceBdt,
        JSON.stringify(['S', 'M', 'L', 'XL']),
        JSON.stringify(['Obsidian Black', 'Charcoal']),
        JSON.stringify({ unit: 'inches', rows: [{ size: 'M', chest: '40', length: '28' }] }),
        'Standard Dhaka & Nationwide courier',
        now
      );
      result = {
        verified: true,
        createdProductId: id,
        sku,
        status: 'draft',
        priceBdt,
      };
      break;
    }

    case 'AUDIT_SECURITY_EVENTS': {
      const logs = db
        .prepare(`SELECT action, actor_role, resource_type, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 15`)
        .all();
      const unverifiedMfaOwners = db
        .prepare(`SELECT COUNT(*) as c FROM users WHERE role IN ('owner','admin') AND mfa_enabled = 0`)
        .get() as { c: number };
      result = {
        verified: true,
        recentAuditEvents: logs,
        privilegedAccountsWithoutMfa: unverifiedMfaOwners.c,
      };
      break;
    }

    case 'LIST_AFFILIATE_PAYOUTS': {
      const payouts = db
        .prepare(
          `SELECT p.id, p.amount_bdt, p.method, p.status, a.code, p.created_at
           FROM affiliate_payouts p JOIN affiliates a ON a.id = p.affiliate_id
           ORDER BY p.created_at DESC`
        )
        .all();
      result = {
        verified: true,
        payouts,
      };
      break;
    }

    case 'RUN_CLOUD_HEALTH': {
      const jobs = db.prepare(`SELECT id, job_type, schedule_cron, status, attempts, last_run_at FROM background_jobs`).all();
      const integrations = db.prepare(`SELECT id, name, status FROM integration_registry`).all();
      result = {
        verified: true,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        jobs,
        integrations,
      };
      break;
    }

    default: {
      result = {
        verified: true,
        advisory: plan.intentSummary,
        steps: plan.steps,
      };
      break;
    }
  }

  db.prepare(
    `UPDATE astra_plans SET status = 'executed', approved_by = ?, execution_result_json = ? WHERE id = ?`
  ).run(actorId, JSON.stringify(result), planId);

  try {
    recordAgentLearning({
      agentId: plan.specialistAgent.toLowerCase().includes('finance')
        ? 'finance'
        : plan.specialistAgent.toLowerCase().includes('coding')
        ? 'coding'
        : plan.specialistAgent.toLowerCase().includes('media') || plan.specialistAgent.toLowerCase().includes('content')
        ? 'media_ads'
        : 'astra',
      topic: `Plan Executed: ${plan.actionType}`,
      observation: plan.intentSummary,
      proactiveSuggestion:
        (plan.proactiveSuggestions && plan.proactiveSuggestions[0]) ||
        'Review execution output and schedule follow-up optimization or storefront showcase publish.',
      sourceEvent: 'astra_plan_execution',
      confidence: 0.9,
    });
  } catch {
    // Non-fatal learning telemetry log
  }

  logAudit(actorId, actorRole, 'ASTRA_PLAN_EXECUTED', 'astra_plan', planId, {
    specialistAgent: plan.specialistAgent,
    actionType: plan.actionType,
  });

  return result;
}
