// Cloudflare Workers Entry for Persistent Edge Database (D1), Media Storage (R2), Queues, and Cron Triggers
// Deployed automatically via GitHub CI/CD (.github/workflows/ci-cd.yml) or `npx wrangler deploy`

export interface Env {
  DB: {
    prepare: (query: string) => {
      bind: (...args: unknown[]) => {
        all: <T = unknown>() => Promise<{ results: T[] }>;
        first: <T = unknown>() => Promise<T | null>;
        run: () => Promise<{ success: boolean }>;
      };
    };
  };
  MEDIA_BUCKET: {
    put: (
      key: string,
      value: ArrayBuffer | ReadableStream | string,
      options?: { httpMetadata?: { contentType?: string } }
    ) => Promise<void>;
    get: (key: string) => Promise<{
      body: ReadableStream;
      httpMetadata?: { contentType?: string };
      size?: number;
      etag?: string;
    } | null>;
  };
  COMMERCE_QUEUE: {
    send: (msg: unknown) => Promise<void>;
  };
  APP_ENV: string;
  API_VERSION: string;
  ASTRA_BRIDGE_SHARED_SECRET?: string;
}

export interface QueueMessage {
  body: {
    jobType: 'inventory_audit' | 'commission_reconcile' | 'tryon_cleanup' | 'astra_digest';
    payload?: Record<string, unknown>;
  };
  ack: () => void;
  retry: () => void;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Edge Health Check backed by live D1 catalog count + R2 bucket status
    if (url.pathname === '/api/v1/health') {
      const productCount = await env.DB.prepare("SELECT COUNT(*) as count FROM products WHERE status = 'active'")
        .bind()
        .first<{ count: number }>();
      return Response.json({
        status: 'ok',
        runtime: 'cloudflare-worker',
        env: env.APP_ENV,
        apiVersion: env.API_VERSION,
        d1Connected: true,
        r2Bound: Boolean(env.MEDIA_BUCKET),
        catalogCount: productCount?.count ?? 0,
      });
    }

    // D1 Edge Catalogue Read Endpoint
    if (url.pathname === '/api/v1/d1/products' && request.method === 'GET') {
      const limit = Math.min(50, Math.max(1, Number(url.searchParams.get('limit') || 24)));
      const { results } = await env.DB.prepare(
        `SELECT id, sku, slug, department, category, name, name_bn, price_bdt, compare_at_bdt, stock_qty, media_key
         FROM products WHERE status = 'active' ORDER BY created_at DESC LIMIT ?`
      )
        .bind(limit)
        .all();
      return Response.json({ source: 'cloudflare_d1', items: results });
    }

    // D1 Privacy-Masked Order Tracking Endpoint
    if (url.pathname.startsWith('/api/v1/d1/orders/track/') && request.method === 'GET') {
      const orderNumber = decodeURIComponent(url.pathname.replace('/api/v1/d1/orders/track/', '').trim()).toUpperCase();
      if (!orderNumber) {
        return Response.json({ error: 'Order number required' }, { status: 400 });
      }
      const order = await env.DB.prepare(
        `SELECT order_number, order_status, payment_status, district, courier_partner, tracking_code, updated_at
         FROM orders WHERE UPPER(order_number) = ?`
      )
        .bind(orderNumber)
        .first();
      if (!order) {
        return Response.json({ error: 'Order not found' }, { status: 404 });
      }
      return Response.json({ source: 'cloudflare_d1', order });
    }

    // R2 Media Public Read Stream (`GET /r2/<objectKey>`)
    if (url.pathname.startsWith('/r2/') && request.method === 'GET') {
      const key = decodeURIComponent(url.pathname.slice(4)).replace(/^\/+/, '');
      if (!key) {
        return Response.json({ error: 'Media key missing' }, { status: 400 });
      }
      const obj = await env.MEDIA_BUCKET.get(key);
      if (!obj) {
        return Response.json({ error: 'Media object not found in R2' }, { status: 404 });
      }
      const headers = new Headers();
      headers.set('Content-Type', obj.httpMetadata?.contentType || 'application/octet-stream');
      headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      if (obj.etag) headers.set('ETag', obj.etag);
      return new Response(obj.body, { headers });
    }

    // Protected R2 Media Upload (`PUT /api/v1/r2/upload?key=...`)
    if (url.pathname === '/api/v1/r2/upload' && request.method === 'PUT') {
      const bridgeKey = request.headers.get('X-ASTRA-BRIDGE-KEY') || '';
      if (!env.ASTRA_BRIDGE_SHARED_SECRET || bridgeKey !== env.ASTRA_BRIDGE_SHARED_SECRET) {
        return Response.json({ error: 'Unauthorized R2 upload' }, { status: 401 });
      }
      const key = url.searchParams.get('key')?.replace(/^\/+/, '');
      if (!key) {
        return Response.json({ error: 'Missing R2 object key query parameter' }, { status: 400 });
      }
      const contentType = request.headers.get('Content-Type') || 'application/octet-stream';
      await env.MEDIA_BUCKET.put(key, await request.arrayBuffer(), {
        httpMetadata: { contentType },
      });
      return Response.json({ uploaded: true, bucket: 'shopnokuthir-media', key, url: `/r2/${key}` }, { status: 201 });
    }

    return Response.json({ error: 'Route handled by primary Vercel origin or D1 Worker router' }, { status: 404 });
  },

  async scheduled(event: { cron: string }, env: Env): Promise<void> {
    if (event.cron === '*/30 * * * *') {
      await env.COMMERCE_QUEUE.send({ jobType: 'inventory_audit', payload: { threshold: 8 } });
    } else if (event.cron === '0 2 * * *') {
      await env.COMMERCE_QUEUE.send({ jobType: 'tryon_cleanup', payload: { maxAgeHours: 24 } });
      await env.COMMERCE_QUEUE.send({ jobType: 'commission_reconcile', payload: { singleLevelOnly: true } });
    }
  },

  async queue(batch: { messages: QueueMessage[] }, env: Env): Promise<void> {
    for (const msg of batch.messages) {
      try {
        if (msg.body.jobType === 'inventory_audit') {
          await env.DB.prepare(
            "UPDATE background_jobs SET status = 'completed', last_run_at = datetime('now'), attempts = attempts + 1 WHERE job_type = 'inventory_audit'"
          )
            .bind()
            .run();
        }
        msg.ack();
      } catch {
        msg.retry();
      }
    }
  },
};
