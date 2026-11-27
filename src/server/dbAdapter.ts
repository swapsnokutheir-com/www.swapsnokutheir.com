import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.ts';

export type DatabaseEngineMode = 'sqlite_wal' | 'cloudflare_d1';

export interface DbHealthMetrics {
  engine: DatabaseEngineMode;
  journalMode: string;
  pageCount: number;
  pageSizeBytes: number;
  estimatedSizeKb: number;
  cloudflareD1Ready: boolean;
  cloudflareD1RestConfigured: boolean;
  r2MediaBucketConfigured: boolean;
  r2PublicUrl: string | null;
  vercelRuntime: boolean;
  tableCounts: {
    products: number;
    categories: number;
    orders: number;
    users: number;
    vendors: number;
    inquiries: number;
    auditLogs: number;
    agentLearnings: number;
    astraPlans: number;
    contentDrafts: number;
  };
}

export interface D1BindingAdapter {
  engine: DatabaseEngineMode;
  queryAll: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T[]>;
  queryFirst: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => Promise<T | undefined>;
  execute: (sql: string, params?: unknown[]) => Promise<{ changes: number }>;
}

/**
 * Runtime abstraction layer keeping Node.js/Express on reliable SQLite WAL (`better-sqlite3`)
 * while providing a clean D1-compatible adapter boundary for Cloudflare Workers edge deployment
 * and optional Cloudflare D1 REST API bridging when running on stateless serverless platforms (Vercel).
 */
export function createSqliteWalAdapter(): D1BindingAdapter {
  return {
    engine: 'sqlite_wal',
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      return db.prepare(sql).all(...params) as T[];
    },
    async queryFirst<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      return db.prepare(sql).get(...params) as T | undefined;
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const info = db.prepare(sql).run(...params);
      return { changes: info.changes };
    },
  };
}

export function isCloudflareD1RestConfigured(): boolean {
  const dbId = process.env.CLOUDFLARE_D1_DATABASE_ID || '';
  return Boolean(
    process.env.CLOUDFLARE_ACCOUNT_ID &&
      process.env.CLOUDFLARE_API_TOKEN &&
      dbId &&
      dbId !== 'REPLACE_WITH_CLOUDFLARE_D1_DATABASE_ID'
  );
}

/**
 * Executes parameterized SQL against Cloudflare D1 via REST API when Vercel or external Node origins
 * bridge directly to Cloudflare D1 storage. Includes an 8s abort timeout and 1 automatic retry for transient 5xx/network hiccups.
 */
export async function executeD1RestQuery<T = Record<string, unknown>>(
  sql: string,
  params: Array<string | number | null> = []
): Promise<{ ok: boolean; results: T[]; error?: string }> {
  if (!isCloudflareD1RestConfigured()) {
    return {
      ok: false,
      results: [],
      error: 'Cloudflare D1 REST credentials (CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_DATABASE_ID, CLOUDFLARE_API_TOKEN) are not configured.',
    };
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID!;
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID!;
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}/query`;

  let lastError = 'Cloudflare D1 request failed';
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.CLOUDFLARE_API_TOKEN}`,
        },
        body: JSON.stringify({ sql, params }),
        signal: AbortSignal.timeout(8000),
      });

      if (!response.ok) {
        lastError = `D1 REST API responded with HTTP ${response.status}`;
        if (response.status >= 500 || response.status === 429) {
          continue;
        }
        return { ok: false, results: [], error: lastError };
      }

      const json = (await response.json()) as {
        success?: boolean;
        result?: Array<{ results?: T[] }>;
        errors?: Array<{ message?: string }>;
      };

      if (!json.success) {
        return {
          ok: false,
          results: [],
          error: json.errors?.[0]?.message || 'Cloudflare D1 query failed',
        };
      }

      return {
        ok: true,
        results: json.result?.[0]?.results || [],
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : 'Cloudflare D1 network error';
    }
  }

  return { ok: false, results: [], error: lastError };
}

export async function probeCloudflareD1(): Promise<{
  status: 'connected' | 'requires_credentials' | 'error';
  latencyMs?: number;
  message: string;
}> {
  if (!isCloudflareD1RestConfigured()) {
    return {
      status: 'requires_credentials',
      message: 'Cloudflare D1 REST credentials not set; using local SQLite WAL + Cloudflare Worker adapter.',
    };
  }
  const startedAt = Date.now();
  const res = await executeD1RestQuery<{ ok_check: number }>('SELECT 1 AS ok_check');
  const latencyMs = Date.now() - startedAt;
  if (res.ok) {
    return {
      status: 'connected',
      latencyMs,
      message: `Cloudflare D1 REST connected (${latencyMs}ms)`,
    };
  }
  return {
    status: 'error',
    latencyMs,
    message: res.error || 'Cloudflare D1 probe failed',
  };
}

export function createCloudflareD1RestAdapter(): D1BindingAdapter {
  return {
    engine: 'cloudflare_d1',
    async queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
      const res = await executeD1RestQuery<T>(sql, params as Array<string | number | null>);
      if (!res.ok) throw new Error(res.error || 'D1 REST queryAll failed');
      return res.results;
    },
    async queryFirst<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
      const res = await executeD1RestQuery<T>(sql, params as Array<string | number | null>);
      if (!res.ok) throw new Error(res.error || 'D1 REST queryFirst failed');
      return res.results[0];
    },
    async execute(sql: string, params: unknown[] = []): Promise<{ changes: number }> {
      const res = await executeD1RestQuery(sql, params as Array<string | number | null>);
      if (!res.ok) throw new Error(res.error || 'D1 REST execute failed');
      return { changes: res.results.length };
    },
  };
}

export function resolveR2MediaUrl(objectKey: string): string | null {
  const cleanKey = objectKey.replace(/^\/+/, '');
  const base = (process.env.CLOUDFLARE_R2_PUBLIC_URL || process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  if (!base || !cleanKey) return null;
  return `${base}/${cleanKey}`;
}

function safeTableCount(tableName: string): number {
  const allowed = new Set([
    'products',
    'categories',
    'orders',
    'users',
    'vendors',
    'inquiries',
    'audit_logs',
    'agent_learnings',
    'astra_plans',
    'content_drafts',
  ]);
  if (!allowed.has(tableName)) return 0;
  try {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${tableName}`).get() as { c: number } | undefined;
    return Number(row?.c || 0);
  } catch {
    return 0;
  }
}

export function getDatabaseHealthMetrics(): DbHealthMetrics {
  let journalMode = 'wal';
  let pageCount = 0;
  let pageSizeBytes = 4096;
  try {
    const jm = db.pragma('journal_mode', { simple: true });
    if (jm) journalMode = String(jm);
    const pc = db.pragma('page_count', { simple: true });
    if (typeof pc === 'number') pageCount = pc;
    const ps = db.pragma('page_size', { simple: true });
    if (typeof ps === 'number') pageSizeBytes = ps;
  } catch {
    // Non-fatal fallback
  }

  const r2PublicUrl = (process.env.CLOUDFLARE_R2_PUBLIC_URL || process.env.R2_PUBLIC_URL || '').trim() || null;

  return {
    engine: isCloudflareD1RestConfigured() && process.env.VERCEL === '1' ? 'cloudflare_d1' : 'sqlite_wal',
    journalMode,
    pageCount,
    pageSizeBytes,
    estimatedSizeKb: Math.round((pageCount * pageSizeBytes) / 1024),
    cloudflareD1Ready: true,
    cloudflareD1RestConfigured: isCloudflareD1RestConfigured(),
    r2MediaBucketConfigured: Boolean(
      process.env.CLOUDFLARE_R2_BUCKET || process.env.R2_BUCKET_NAME || r2PublicUrl
    ),
    r2PublicUrl,
    vercelRuntime: process.env.VERCEL === '1',
    tableCounts: {
      products: safeTableCount('products'),
      categories: safeTableCount('categories'),
      orders: safeTableCount('orders'),
      users: safeTableCount('users'),
      vendors: safeTableCount('vendors'),
      inquiries: safeTableCount('inquiries'),
      auditLogs: safeTableCount('audit_logs'),
      agentLearnings: safeTableCount('agent_learnings'),
      astraPlans: safeTableCount('astra_plans'),
      contentDrafts: safeTableCount('content_drafts'),
    },
  };
}

function readFirebaseBlueprintConfig(): {
  configured: boolean;
  projectId: string | null;
  firestoreDatabaseId: string | null;
} {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) {
      return { configured: false, projectId: null, firestoreDatabaseId: null };
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    return {
      configured: Boolean(parsed.projectId && parsed.firestoreDatabaseId),
      projectId: parsed.projectId || null,
      firestoreDatabaseId: parsed.firestoreDatabaseId || null,
    };
  } catch {
    return { configured: false, projectId: null, firestoreDatabaseId: null };
  }
}

export function getMultiCloudPipelineHealth() {
  const dbMetrics = getDatabaseHealthMetrics();
  const firebaseCfg = readFirebaseBlueprintConfig();
  const workerConfigured =
    fs.existsSync(path.resolve(process.cwd(), 'cloudflare', 'worker.ts')) &&
    fs.existsSync(path.resolve(process.cwd(), 'wrangler.toml'));
  const vercelConfigured =
    fs.existsSync(path.resolve(process.cwd(), 'vercel.json')) &&
    fs.existsSync(path.resolve(process.cwd(), 'api', 'index.ts'));

  return {
    googleCloud: {
      provider: 'Google Cloud / AI Studio Gemini API',
      geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
      status: process.env.GEMINI_API_KEY ? 'connected' : 'requires_credentials',
      models: {
        chatPrimary: 'gemini-4-hydrogen',
        chatFallback: 'gemini-3.1-flash-lite',
        liveVoice: 'gemini-3.8-live',
        speechTts: 'gemini-3.8-flash-lite-tts',
        transcription: 'gemini-3.5-transcribe',
        virtualTryOn: 'gemini-3.1-flash-lite-image',
      },
      liveWsPath: '/ws/liza-live',
      backupAgentReady: true,
    },
    firebase: {
      provider: 'Firebase Authentication & Cloud Firestore',
      configured: firebaseCfg.configured,
      status: firebaseCfg.configured ? 'connected' : 'requires_credentials',
      projectId: firebaseCfg.projectId,
      firestoreDatabaseId: firebaseCfg.firestoreDatabaseId,
      rulesConfigured: fs.existsSync(path.resolve(process.cwd(), 'firestore.rules')),
    },
    cloudflare: {
      provider: 'Cloudflare Workers + D1 + R2 Edge',
      workerConfigured,
      d1RestConfigured: dbMetrics.cloudflareD1RestConfigured,
      r2MediaBucketConfigured: dbMetrics.r2MediaBucketConfigured,
      r2PublicUrl: dbMetrics.r2PublicUrl,
      status: dbMetrics.cloudflareD1RestConfigured ? 'd1_rest_live' : workerConfigured ? 'worker_adapter_ready' : 'pending',
    },
    vercel: {
      provider: 'Vercel Edge + Serverless API Adapter',
      configured: vercelConfigured,
      activeRuntime: dbMetrics.vercelRuntime,
      domain: 'swapsnokutheir.com',
      status: vercelConfigured ? 'configured' : 'pending',
    },
    lizaSalesContinuity: {
      primaryLiveVoice: 'gemini-3.8-live (/ws/liza-live)',
      backupSalesAgent: 'LIZA Backup Sales Representative (REST Chat + Voice Note STT + TTS + Catalog Deterministic Continuity)',
      status: 'active',
    },
  };
}

