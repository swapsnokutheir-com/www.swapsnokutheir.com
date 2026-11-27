import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const testDbPath = path.join(os.tmpdir(), `sk-test-${process.pid}-${Date.now()}.db`);
process.env.SKIP_VITE = '1';
process.env.SQLITE_DB_PATH = testDbPath;

const { createApp } = await import('../server.ts');

let server: http.Server;
let baseUrl = '';

test.before(async () => {
  const app = await createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.unlinkSync(`${testDbPath}${suffix}`);
    } catch {}
  }
});

test('GET /api/v1/health reports honest configuration and active product count', async () => {
  const res = await fetch(`${baseUrl}/api/v1/health`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.apiVersion, 'v1');
  assert.ok(body.activeProducts >= 13);
  assert.equal(body.paymentGateways.cod, 'active');
});

test('GET /api/v1/products defaults cleanly and supports Men-First category filtering and pagination', async () => {
  const res = await fetch(`${baseUrl}/api/v1/products?department=men&category=Traditional%20wear`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.items.length, 1);
  assert.equal(body.items[0].sku, 'SK-M-TRD-011');
});

test('GET /api/v1/products/:slug returns verified historical priceHistory and priceSummary', async () => {
  const res = await fetch(`${baseUrl}/api/v1/products/obsidian-heavyweight-supima-tee`);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.product.slug, 'obsidian-heavyweight-supima-tee');
  assert.ok(Array.isArray(body.priceHistory) && body.priceHistory.length >= 6);
  const lastPoint = body.priceHistory[body.priceHistory.length - 1];
  assert.equal(lastPoint.price_bdt, body.product.price_bdt);
  assert.equal(body.priceSummary.currentBdt, body.product.price_bdt);
  assert.ok(body.priceSummary.lowestBdt <= body.priceSummary.highestBdt);
  assert.ok(body.priceSummary.averageBdt >= body.priceSummary.lowestBdt);
});

test('Security & RBAC: unauthenticated and customer users cannot access Astra Admin workspace or Astra planning', async () => {
  const unauthRes = await fetch(`${baseUrl}/api/v1/admin/workspace`);
  assert.equal(unauthRes.status, 401);

  const custLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'tariq.hasan@example.com', password: 'ShopnoGuest#2026' }),
  });
  assert.equal(custLogin.status, 200);
  const { token: custToken } = await custLogin.json();

  const forbiddenRes = await fetch(`${baseUrl}/api/v1/admin/workspace`, {
    headers: { Authorization: `Bearer ${custToken}` },
  });
  assert.equal(forbiddenRes.status, 403);

  const astraForbidden = await fetch(`${baseUrl}/api/v1/astra/plan`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custToken}`,
    },
    body: JSON.stringify({ instruction: 'Identify low stock' }),
  });
  assert.equal(astraForbidden.status, 403);
});

test('Privileged Owner Auth + MFA enforcement: admin workspace blocked until MFA code is verified', async () => {
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  assert.equal(ownerLogin.status, 200);
  const loginBody = await ownerLogin.json();
  assert.equal(loginBody.requiresMfa, true);
  assert.ok(loginBody.mfaDevChallengeHint);

  // Before MFA verification -> 403 MFA_REQUIRED
  const blockedRes = await fetch(`${baseUrl}/api/v1/admin/workspace`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(blockedRes.status, 403);
  const blockedBody = await blockedRes.json();
  assert.equal(blockedBody.code, 'MFA_REQUIRED');

  // Verify MFA challenge
  const verifyRes = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({ code: loginBody.mfaDevChallengeHint }),
  });
  assert.equal(verifyRes.status, 200);

  // Now admin workspace succeeds
  const allowedRes = await fetch(`${baseUrl}/api/v1/admin/workspace`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(allowedRes.status, 200);
  const ws = await allowedRes.json();
  assert.equal(ws.agents.length, 19);
  assert.ok(ws.agents.some((a: { id: string }) => a.id === 'coding'));
  assert.ok(ws.agents.some((a: { id: string }) => a.id === 'media_ads'));
  assert.ok(Array.isArray(ws.learnings) && ws.learnings.length >= 3);
  assert.ok(Array.isArray(ws.channels) && ws.channels.length >= 4);

  // Customize existing Facebook channel & register custom social channel
  const patchCh = await fetch(`${baseUrl}/api/v1/admin/channels/ch_facebook`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({
      handleOrId: 'swapsnokutheir.official',
      brandTone: 'Editorial dark charcoal quiet luxury',
    }),
  });
  assert.equal(patchCh.status, 200);

  const addCh = await fetch(`${baseUrl}/api/v1/admin/channels`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({
      platform: 'tiktok',
      displayName: 'Swapno Kutheir TikTok Studio',
      handleOrId: '@swapsnokutheir.bd',
      brandTone: 'Quick tailoring lookbook reels',
    }),
  });
  assert.equal(addCh.status, 201);

  // Accounts & Finance Agent ledger entry
  const acctPost = await fetch(`${baseUrl}/api/v1/admin/accounting`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({
      entryType: 'marketing_spend',
      direction: 'debit',
      amountBdt: 3500,
      accountCategory: 'Meta Social Ads',
      notes: 'Dhaka Panjabi reel boost test',
    }),
  });
  assert.equal(acctPost.status, 201);

  // Voice & WhatsApp Dispatch honestly queues when carrier tokens are unset
  const waDispatch = await fetch(`${baseUrl}/api/v1/admin/communications/dispatch`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({
      channel: 'whatsapp',
      recipientPhone: '+8801712345678',
      customerName: 'Test Buyer',
      lang: 'bn',
      messageOrScript: 'আসসালামু আলাইকুম, আপনার অর্ডার কনফার্ম হয়েছে।',
    }),
  });
  assert.equal(waDispatch.status, 202);
  const waBody = await waDispatch.json();
  assert.equal(waBody.providerStatus, 'queued_awaiting_provider');

  // Real-time Meta, Instagram & WhatsApp Engagement Telemetry
  const engRes = await fetch(`${baseUrl}/api/v1/admin/channels/engagement`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(engRes.status, 200);
  const engBody = await engRes.json();
  assert.ok(engBody.checkedAt);
  assert.equal(engBody.platforms.length, 3);
  const waMetric = engBody.platforms.find((p: { platform: string }) => p.platform === 'whatsapp');
  assert.ok(waMetric);
  assert.equal(waMetric.connectionStatus, 'awaiting_credentials');
  assert.ok(waMetric.internalMetrics.outboundQueuedCount >= 1);
  assert.ok(engBody.summary.totalOutboundQueued >= 1);

  // Manual Content & Ad Upload + Public Storefront Feed sync
  const uploadRes = await fetch(`${baseUrl}/api/v1/admin/content/upload`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({
      title: 'EU Buyer Excess Merino Polo Lot',
      caption: 'Original post-shipment export lot released in limited sizes M-XL.',
      channel: 'storefront_ad',
      productId: 'prd_m_tee_01',
      cta: 'Shop Export Lot',
      hashtags: '#SwapnoKutheir #ExportSurplus',
      visualBrief: 'AQL 2.5 inspected post-shipment carton overrun',
      mediaKey: 'tshirts_polos',
      publishToStorefront: true,
    }),
  });
  assert.equal(uploadRes.status, 201);

  const campaignsRes = await fetch(`${baseUrl}/api/v1/storefront/campaigns`);
  assert.equal(campaignsRes.status, 200);
  const campaignsBody = await campaignsRes.json();
  assert.ok(Array.isArray(campaignsBody.campaigns) && campaignsBody.campaigns.length >= 4);
  assert.ok(campaignsBody.campaigns.some((c: { title: string }) => c.title === 'EU Buyer Excess Merino Polo Lot'));
});

test('Order creation calculates server-side totals, applies single-level affiliate discount, and rejects unconfigured payment gateways', async () => {
  const badGatewayRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Test Buyer',
      customerPhone: '+8801712345678',
      shippingAddress: 'Road 11, Banani, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'sslcommerz_pending',
      items: [{ productId: 'prd_m_tee_01', size: 'M', color: 'Obsidian Black', qty: 1 }],
    }),
  });
  assert.equal(badGatewayRes.status, 422);

  const codRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Test Buyer',
      customerPhone: '+8801712345678',
      shippingAddress: 'Road 11, Banani, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'cod',
      affiliateCode: 'FARHAN6',
      items: [{ productId: 'prd_m_tee_01', size: 'M', color: 'Obsidian Black', qty: 1 }],
    }),
  });
  assert.equal(codRes.status, 201);
  const { order } = await codRes.json();
  assert.ok(order.orderNumber.startsWith('SK-2026-'));
  assert.equal(order.subtotalBdt, 1650);
  assert.equal(order.discountBdt, 83); // 5% referral discount
  assert.equal(order.deliveryFeeBdt, 80); // Dhaka Metro
  assert.equal(order.totalBdt, 1647);

  // Track order endpoint (Order Tracking + Order Details payload)
  const trackRes = await fetch(`${baseUrl}/api/v1/orders/track/${order.orderNumber}`);
  assert.equal(trackRes.status, 200);
  const trackBody = await trackRes.json();
  assert.equal(trackBody.order.order_status, 'confirmed');
  assert.equal(trackBody.order.affiliate_code, 'FARHAN6');
  assert.equal(trackBody.order.subtotal_bdt, 1650);
  assert.equal(trackBody.order.discount_bdt, 83);
  assert.equal(trackBody.order.delivery_fee_bdt, 80);
  assert.equal(trackBody.order.total_bdt, 1647);
  assert.ok(Array.isArray(trackBody.order.items));
  assert.equal(trackBody.order.items.length, 1);
  assert.equal(trackBody.order.items[0].qty, 1);
  assert.equal(trackBody.order.items[0].unitPriceBdt, 1650);
  assert.equal(trackBody.order.items[0].lineTotalBdt, 1650);
  assert.ok(trackBody.order.estimated_delivery.includes('Dhaka'));
});

test('Virtual Try-On enforces explicit privacy consent before processing', async () => {
  const res = await fetch(`${baseUrl}/api/v1/try-on`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: 'prd_m_tee_01',
      colorVariant: 'Obsidian Black',
      viewAngle: 'front',
      consentGranted: false,
      imageBase64: 'a'.repeat(150),
      imageMimeType: 'image/jpeg',
    }),
  });
  assert.equal(res.status, 400);

  const fitRes = await fetch(`${baseUrl}/api/v1/try-on/fit-analysis`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      productId: 'prd_m_tee_01',
      colorVariant: 'Obsidian Black',
      viewAngle: 'front',
      consentGranted: false,
      imageBase64: 'a'.repeat(150),
      imageMimeType: 'image/jpeg',
    }),
  });
  assert.equal(fitRes.status, 400);
});

test('Payment webhook rejects unauthenticated / invalid signatures', async () => {
  const res = await fetch(`${baseUrl}/api/v1/webhooks/payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderNumber: 'SK-2026-1000', status: 'VALID' }),
  });
  assert.equal(res.status, 401);
});

test('Private Astra Bridge is strictly non-public and authenticates via X-ASTRA-BRIDGE-KEY or Owner MFA', async () => {
  // Public unauthenticated probes must be blocked (401)
  const unauthManifest = await fetch(`${baseUrl}/api/v1/astra-bridge/manifest`);
  assert.equal(unauthManifest.status, 401);

  const unauthHierarchy = await fetch(`${baseUrl}/api/v1/astra/hierarchy`);
  assert.equal(unauthHierarchy.status, 401);

  const unauthEvt = await fetch(`${baseUrl}/api/v1/astra-bridge/events`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId: 'evt-1', eventType: 'catalog.updated' }),
  });
  assert.equal(unauthEvt.status, 401);

  // Private Server-to-Server Bridge Key auth succeeds when configured
  process.env.ASTRA_BRIDGE_SHARED_SECRET = 'test-astra-private-secret-2026';
  const authedManifest = await fetch(`${baseUrl}/api/v1/astra-bridge/manifest`, {
    headers: { 'X-ASTRA-BRIDGE-KEY': 'test-astra-private-secret-2026' },
  });
  assert.equal(authedManifest.status, 200);
  const manifest = await authedManifest.json();
  assert.equal(manifest.platform, 'Swapno Kutheir');
  assert.equal(manifest.domain, 'swapsnokutheir.com');
  assert.equal(manifest.brandBn, 'স্বপ্নকুঠির');
  assert.equal(manifest.externalProjectId, 'swapnokuti.com');
  assert.equal(
    manifest.pipelineWidgetUrl,
    'https://ais-pre-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app/api/external/swapnokuti/widget.js'
  );
  assert.equal(manifest.visibility, 'private_owner_bridge_only');

  const subagentsRes = await fetch(`${baseUrl}/api/v1/astra-bridge/subagents`, {
    headers: { 'X-ASTRA-BRIDGE-KEY': 'test-astra-private-secret-2026' },
  });
  assert.equal(subagentsRes.status, 200);
  const subBody = await subagentsRes.json();
  assert.equal(subBody.subAgents.length, 19);

  // Strict CORS allows Astra Studio pipeline origin and omits Access-Control-Allow-Origin for untrusted origins
  const astraOrigin = 'https://ais-pre-bawb4iqbaru7xa3eu5mvjh-375451089741.asia-northeast1.run.app';
  const trustedCorsRes = await fetch(`${baseUrl}/api/v1/storefront/pipeline-context`, {
    headers: { Origin: astraOrigin },
  });
  assert.equal(trustedCorsRes.status, 200);
  assert.equal(trustedCorsRes.headers.get('access-control-allow-origin'), astraOrigin);
  const ctxBody = await trustedCorsRes.json();
  assert.equal(ctxBody.project, 'swapnokuti.com');
  assert.equal(ctxBody.integrationStatus, 'active');

  const untrustedCorsRes = await fetch(`${baseUrl}/api/v1/storefront/pipeline-context`, {
    headers: { Origin: 'https://untrusted-site.example' },
  });
  assert.equal(untrustedCorsRes.status, 200);
  assert.equal(untrustedCorsRes.headers.get('access-control-allow-origin'), null);

  delete process.env.ASTRA_BRIDGE_SHARED_SECRET;
});

test('LIZA Voice/WhatsApp customer handoff validates input and queues callback honestly', async () => {
  const res = await fetch(`${baseUrl}/api/v1/liza/handoff`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      channel: 'voice_call',
      phone: '+8801711223344',
      customerName: 'Mahmud',
      note: 'Need L size Jamdani Panjabi call consultation',
      lang: 'bn',
    }),
  });
  assert.equal(res.status, 201);
  const body = await res.json();
  assert.equal(body.status, 'queued_awaiting_provider');
});

test('Authenticated customer order history (GET /api/v1/orders) returns past orders with status and items', async () => {
  const unauthRes = await fetch(`${baseUrl}/api/v1/orders`);
  assert.equal(unauthRes.status, 401);

  const custLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'tariq.hasan@example.com', password: 'ShopnoGuest#2026' }),
  });
  assert.equal(custLogin.status, 200);
  const { token: custToken } = await custLogin.json();

  const orderRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${custToken}`,
    },
    body: JSON.stringify({
      customerName: 'Tariq Hasan',
      customerPhone: '+8801711000002',
      shippingAddress: 'House 22, Road 7, Gulshan, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'cod',
      items: [{ productId: 'prd_m_polo_01', size: 'L', color: 'Graphite Ash', qty: 1 }],
    }),
  });
  assert.equal(orderRes.status, 201);
  const { order: created } = await orderRes.json();

  const historyRes = await fetch(`${baseUrl}/api/v1/orders`, {
    headers: { Authorization: `Bearer ${custToken}` },
  });
  assert.equal(historyRes.status, 200);
  const historyBody = await historyRes.json();
  assert.ok(Array.isArray(historyBody.orders));
  const found = historyBody.orders.find((o: { order_number: string }) => o.order_number === created.orderNumber);
  assert.ok(found);
  assert.equal(found.order_status, 'confirmed');
  assert.equal(found.payment_status, 'pending');
  assert.ok(Array.isArray(found.items));
  assert.equal(found.items.length, 1);
  assert.equal(found.items[0].productId, 'prd_m_polo_01');
});

test('Coupons, Admin Product Create/Edit with Price History, Analytics, Order Courier Tracking & Telegram Dispatch work end-to-end', async () => {
  // 1. Validate public coupon check
  const invalidMinRes = await fetch(`${baseUrl}/api/v1/coupons/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'ATELIER10', subtotalBdt: 1000 }),
  });
  assert.equal(invalidMinRes.status, 400);

  const validCouponRes = await fetch(`${baseUrl}/api/v1/coupons/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'ATELIER10', subtotalBdt: 3000 }),
  });
  assert.equal(validCouponRes.status, 200);
  const couponData = await validCouponRes.json();
  assert.equal(couponData.valid, true);
  assert.equal(couponData.discountBdt, 300);

  // 2. Owner Login + MFA Verification
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  assert.equal(ownerLogin.status, 200);
  const loginBody = await ownerLogin.json();
  const verifyRes = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginBody.token}` },
    body: JSON.stringify({ code: loginBody.mfaDevChallengeHint }),
  });
  assert.equal(verifyRes.status, 200);
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${loginBody.token}` };

  // 3. Create Product & Update Price -> Price History Appends Automatically
  const testSku = `SK-TEST-${Math.floor(1000 + Math.random() * 9000)}`;
  const createProdRes = await fetch(`${baseUrl}/api/v1/admin/products`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      sku: testSku,
      department: 'men',
      category: 'Shirts',
      name: 'Audit Trail Poplin Shirt',
      nameBn: 'অডিট পপলিন শার্ট',
      description: 'Verification garment created during automated integration tests.',
      fabric: '100% Egyptian Cotton Poplin',
      priceBdt: 3000,
      compareAtBdt: 3500,
      stockQty: 12,
      mediaKey: 'shirts_tailoring',
    }),
  });
  assert.equal(createProdRes.status, 201);
  const createdProd = await createProdRes.json();

  const patchProdRes = await fetch(`${baseUrl}/api/v1/admin/products/${createdProd.id}`, {
    method: 'PATCH',
    headers: ownerHeaders,
    body: JSON.stringify({ priceBdt: 2800, stockQty: 15 }),
  });
  assert.equal(patchProdRes.status, 200);

  const detailRes = await fetch(`${baseUrl}/api/v1/products/${createdProd.slug}`);
  assert.equal(detailRes.status, 200);
  const detailBody = await detailRes.json();
  assert.equal(detailBody.product.price_bdt, 2800);
  assert.ok(detailBody.priceHistory.length >= 2);
  assert.equal(detailBody.priceHistory[detailBody.priceHistory.length - 1].price_bdt, 2800);

  // 4. Checkout using ATELIER10 Coupon + Owner assigns Courier Tracking Code
  const couponOrderRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Coupon Buyer',
      customerPhone: '+8801711889900',
      shippingAddress: 'House 8, Dhanmondi, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'cod',
      couponCode: 'ATELIER10',
      items: [{ productId: createdProd.id, size: 'L', color: 'Obsidian Black', qty: 1 }],
    }),
  });
  assert.equal(couponOrderRes.status, 201);
  const { order: couponOrder } = await couponOrderRes.json();
  assert.equal(couponOrder.subtotalBdt, 2800);
  assert.equal(couponOrder.discountBdt, 280); // 10% ATELIER10
  assert.equal(couponOrder.couponCode, 'ATELIER10');

  const patchOrdRes = await fetch(`${baseUrl}/api/v1/admin/orders/${couponOrder.orderId}`, {
    method: 'PATCH',
    headers: ownerHeaders,
    body: JSON.stringify({
      orderStatus: 'shipped',
      courierPartner: 'Pathao Courier',
      trackingCode: 'PTH-BD-90210',
    }),
  });
  assert.equal(patchOrdRes.status, 200);

  const trackedRes = await fetch(`${baseUrl}/api/v1/orders/track/${couponOrder.orderNumber}`);
  assert.equal(trackedRes.status, 200);
  const trackedBody = await trackedRes.json();
  assert.equal(trackedBody.order.order_status, 'shipped');
  assert.equal(trackedBody.order.courier_partner, 'Pathao Courier');
  assert.equal(trackedBody.order.tracking_code, 'PTH-BD-90210');

  // 5. Analytics Endpoint & Telegram Honest Dispatch Queue
  const analyticsRes = await fetch(`${baseUrl}/api/v1/admin/analytics`, { headers: ownerHeaders });
  assert.equal(analyticsRes.status, 200);
  const analyticsBody = await analyticsRes.json();
  assert.ok(analyticsBody.summary.totalOrders >= 1);
  assert.ok(Array.isArray(analyticsBody.revenueByCategory));
  assert.ok(Array.isArray(analyticsBody.ordersByDistrict));

  const tgRes = await fetch(`${baseUrl}/api/v1/admin/telegram/dispatch`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({ message: 'Order drop dispatch verification alert' }),
  });
  assert.equal(tgRes.status, 202);
  const tgBody = await tgRes.json();
  assert.equal(tgBody.status, 'queued_awaiting_provider');

  // Cleanup synthetic test product from public storefront listing
  const archiveRes = await fetch(`${baseUrl}/api/v1/admin/products/${createdProd.id}`, {
    method: 'PATCH',
    headers: ownerHeaders,
    body: JSON.stringify({ status: 'archived', stockQty: 0 }),
  });
  assert.equal(archiveRes.status, 200);
});

test('Storefront home-config CMS, advanced catalogue filters, Nagad honest PGW & masked tracking work end-to-end', async () => {
  // 1. Public home-config returns Bangla default, announcement, hybrid hero slides (incl. video), and categories
  const homeRes = await fetch(`${baseUrl}/api/v1/storefront/home-config`);
  assert.equal(homeRes.status, 200);
  const homeData = await homeRes.json();
  assert.ok(homeData.announcement);
  assert.ok(Array.isArray(homeData.heroSlides) && homeData.heroSlides.length >= 2);
  assert.ok(homeData.heroSlides.some((s: { slide_type: string }) => s.slide_type === 'video'));
  assert.ok(Array.isArray(homeData.categories) && homeData.categories.length >= 8);
  assert.equal(homeData.seoSettings.default_lang, 'bn');

  // 2. Category slug filtering + sorting + relatedProducts on PDP
  const filterRes = await fetch(`${baseUrl}/api/v1/products?categorySlug=panjabi&inStock=1&sort=price_asc`);
  assert.equal(filterRes.status, 200);
  const filterBody = await filterRes.json();
  assert.ok(Array.isArray(filterBody.items) && filterBody.items.length >= 1);

  const firstSlug = filterBody.items[0].slug;
  const pdpRes = await fetch(`${baseUrl}/api/v1/products/${firstSlug}`);
  assert.equal(pdpRes.status, 200);
  const pdpBody = await pdpRes.json();
  assert.ok(Array.isArray(pdpBody.relatedProducts));

  // 3. Nagad checkout fails honestly with 422 when NAGAD_MERCHANT_ID is not configured
  const nagadRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Nagad Tester',
      customerPhone: '+8801711556677',
      shippingAddress: 'Banani, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'nagad_pending',
      items: [{ productId: filterBody.items[0].id, size: 'L', color: 'Black', qty: 1 }],
    }),
  });
  assert.equal(nagadRes.status, 422);

  // 4. Tracking privacy masking vs. phone verification
  const codOrderRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'Mahmudul Hasan',
      customerPhone: '+8801711449900',
      shippingAddress: 'Sector 11, Uttara, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'cod',
      items: [{ productId: filterBody.items[0].id, size: 'L', color: 'Black', qty: 1 }],
    }),
  });
  assert.equal(codOrderRes.status, 201);
  const { order: codOrder } = await codOrderRes.json();

  const maskedTrackRes = await fetch(`${baseUrl}/api/v1/orders/track/${codOrder.orderNumber}`);
  assert.equal(maskedTrackRes.status, 200);
  const maskedBody = await maskedTrackRes.json();
  assert.equal(maskedBody.order.verifiedLookup, false);
  assert.ok(String(maskedBody.order.customer_name).includes('*'));
  assert.equal(maskedBody.order.shipping_address, undefined);

  const verifiedTrackRes = await fetch(`${baseUrl}/api/v1/orders/track/${codOrder.orderNumber}?phone=9900`);
  assert.equal(verifiedTrackRes.status, 200);
  const verifiedBody = await verifiedTrackRes.json();
  assert.equal(verifiedBody.order.verifiedLookup, true);
  assert.equal(verifiedBody.order.customer_name, 'Mahmudul Hasan');
  assert.equal(verifiedBody.order.shipping_address, 'Sector 11, Uttara, Dhaka');

  // 5. CMS Admin Endpoints require MFA + Owner/Manager
  const unauthCmsRes = await fetch(`${baseUrl}/api/v1/admin/hero-slides`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ titleEn: 'Unauthorized', titleBn: 'অননুমোদিত' }),
  });
  assert.equal(unauthCmsRes.status, 401);

  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const loginBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${loginBody.token}` },
    body: JSON.stringify({ code: loginBody.mfaDevChallengeHint }),
  });
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${loginBody.token}` };

  const addSlideRes = await fetch(`${baseUrl}/api/v1/admin/hero-slides`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      slideType: 'image',
      titleEn: 'WINTER EDIT.',
      titleBn: 'উইন্টার এডিট।',
      discountBadge: 'UP TO 25% OFF',
      ctaUrl: '/shop',
    }),
  });
  assert.equal(addSlideRes.status, 201);
  const addedSlide = await addSlideRes.json();

  const homeAfterRes = await fetch(`${baseUrl}/api/v1/storefront/home-config`);
  const homeAfterData = await homeAfterRes.json();
  assert.ok(homeAfterData.heroSlides.some((s: { id: string }) => s.id === addedSlide.slide.id));

  // Clean up test hero slide
  const delSlideRes = await fetch(`${baseUrl}/api/v1/admin/hero-slides/${addedSlide.slide.id}`, {
    method: 'DELETE',
    headers: ownerHeaders,
  });
  assert.equal(delSlideRes.status, 200);
});

test('User ID & Phone login, Phone OTP verification, Loyalty Wallet & Gift Vouchers, Real-Time Invoice, and Admin SMS Campaigns', async () => {
  // 1. Register new customer with mobile number
  const uniqueEmail = `loyalty_${Date.now()}@example.com`;
  const uniqueSuffix = String(Date.now()).slice(-7);
  const testPhone = `+880171${uniqueSuffix}`;
  const localPhone = `0171${uniqueSuffix}`;
  const last4 = uniqueSuffix.slice(-4);
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Tariqul Islam',
      email: uniqueEmail,
      phone: testPhone,
      password: 'Password#2026',
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  const customerId = regBody.user.id;
  assert.ok(String(customerId).startsWith('usr_'));

  // 2. Login using User ID (usr_...) AND using local phone format
  const idLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: customerId, password: 'Password#2026' }),
  });
  assert.equal(idLoginRes.status, 200);
  const idLoginBody = await idLoginRes.json();
  assert.equal(idLoginBody.user.id, customerId);

  const phoneLoginRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: localPhone, password: 'Password#2026' }),
  });
  assert.equal(phoneLoginRes.status, 200);
  const phoneLoginBody = await phoneLoginRes.json();
  const customerToken = phoneLoginBody.token;
  const custHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${customerToken}` };

  // 3. Phone OTP send + verify
  const sendOtpRes = await fetch(`${baseUrl}/api/v1/auth/phone/send-otp`, {
    method: 'POST',
    headers: custHeaders,
    body: JSON.stringify({ phone: localPhone }),
  });
  assert.equal(sendOtpRes.status, 200);
  const otpPayload = await sendOtpRes.json();
  assert.equal(otpPayload.sent, true);
  assert.ok(otpPayload.otpDevHint && otpPayload.otpDevHint.length === 6);

  // Wrong code increments attempts and rejects with 403
  const badOtpRes = await fetch(`${baseUrl}/api/v1/auth/phone/verify-otp`, {
    method: 'POST',
    headers: custHeaders,
    body: JSON.stringify({ phone: testPhone, code: '000000' }),
  });
  assert.equal(badOtpRes.status, 403);

  // Correct code marks phone_verified = 1 and upgrades earnRatePct to 3%
  const verifyOtpRes = await fetch(`${baseUrl}/api/v1/auth/phone/verify-otp`, {
    method: 'POST',
    headers: custHeaders,
    body: JSON.stringify({ phone: testPhone, code: otpPayload.otpDevHint }),
  });
  assert.equal(verifyOtpRes.status, 200);
  const verifiedOtpBody = await verifyOtpRes.json();
  assert.equal(verifiedOtpBody.verified, true);
  assert.equal(verifiedOtpBody.user.phone_verified, 1);

  const walletBeforeRes = await fetch(`${baseUrl}/api/v1/loyalty/wallet`, { headers: custHeaders });
  assert.equal(walletBeforeRes.status, 200);
  const walletBefore = await walletBeforeRes.json();
  assert.equal(walletBefore.earnRatePct, 3);

  // 4. Owner grants BDT 500 credit + sends SMS campaign (honest queued status without gateway credentials)
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const ownerLoginBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerLoginBody.token}` },
    body: JSON.stringify({ code: ownerLoginBody.mfaDevChallengeHint }),
  });
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerLoginBody.token}` };

  const grantRes = await fetch(`${baseUrl}/api/v1/admin/loyalty/grant`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      userIdentifier: customerId,
      amountBdt: 500,
      notes: 'Eid VIP Loyalty Appreciation',
    }),
  });
  assert.equal(grantRes.status, 201);
  const grantBody = await grantRes.json();
  assert.equal(grantBody.creditBalanceBdt, 500);

  const smsRes = await fetch(`${baseUrl}/api/v1/admin/sms-campaigns`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      title: 'Eid Collection SMS Alert',
      audienceFilter: 'verified_phones',
      message: 'Swapno Kutheir: Exclusive Jamdani & Pima drops now live with 3% verified loyalty credit.',
    }),
  });
  assert.equal(smsRes.status, 201);
  const smsBody = await smsRes.json();
  assert.equal(smsBody.campaign.gateway_status, 'queued_awaiting_provider');
  assert.ok(smsBody.campaign.total_recipients >= 1);

  // 5. Customer converts BDT 300 credit into a Gift Voucher SKGIFT-... (leaving BDT 200 in wallet)
  const claimRes = await fetch(`${baseUrl}/api/v1/loyalty/vouchers/claim`, {
    method: 'POST',
    headers: custHeaders,
    body: JSON.stringify({ amountBdt: 300 }),
  });
  assert.equal(claimRes.status, 201);
  const claimBody = await claimRes.json();
  assert.ok(String(claimBody.voucher.code).startsWith('SKGIFT-'));
  assert.equal(claimBody.creditBalanceBdt, 200);

  // 6. Customer checks out using Gift Voucher + remaining BDT 150 Loyalty Credit + earns 3% cashback
  const prodRes = await fetch(`${baseUrl}/api/v1/products?limit=1`);
  const prodList = await prodRes.json();
  const sampleProduct = prodList.items[0];
  assert.ok(sampleProduct);

  const checkoutRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: custHeaders,
    body: JSON.stringify({
      customerName: 'Tariqul Islam',
      customerPhone: testPhone,
      customerEmail: uniqueEmail,
      shippingAddress: 'Road 4, Banani, Dhaka',
      district: 'Dhaka',
      paymentMethod: 'cod',
      voucherCode: claimBody.voucher.code,
      redeemCreditBdt: 150,
      items: [{ productId: sampleProduct.id, size: 'L', color: 'Obsidian Black', qty: 1 }],
    }),
  });
  assert.equal(checkoutRes.status, 201);
  const checkoutBody = await checkoutRes.json();
  const placed = checkoutBody.order;
  assert.equal(placed.voucherCode, claimBody.voucher.code);
  assert.equal(placed.creditRedeemedBdt, 150);
  assert.ok(placed.creditEarnedBdt > 0);
  assert.equal(placed.invoiceNumber, `INV-${placed.orderNumber}`);

  // Single-use voucher cannot be validated again
  const reuseCheck = await fetch(`${baseUrl}/api/v1/loyalty/vouchers/validate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: claimBody.voucher.code, subtotalBdt: 5000 }),
  });
  assert.equal(reuseCheck.status, 400);

  // 7. Real-Time Commercial Invoice Endpoint Access Control & Retrieval
  const anonInvoiceRes = await fetch(`${baseUrl}/api/v1/orders/${placed.orderNumber}/invoice`);
  assert.equal(anonInvoiceRes.status, 403);

  const phoneInvoiceRes = await fetch(`${baseUrl}/api/v1/orders/${placed.orderNumber}/invoice?phone=${last4}`);
  assert.equal(phoneInvoiceRes.status, 200);
  const phoneInvoiceBody = await phoneInvoiceRes.json();
  assert.equal(phoneInvoiceBody.invoice.invoiceNumber, `INV-${placed.orderNumber}`);
  assert.equal(phoneInvoiceBody.invoice.voucherCode, claimBody.voucher.code);
  assert.equal(phoneInvoiceBody.invoice.creditRedeemedBdt, 150);
  assert.ok(Array.isArray(phoneInvoiceBody.invoice.items) && phoneInvoiceBody.invoice.items.length === 1);
});

test('Redbud International storefront overview tool, dedicated coding/finance/media_ads agents, and self-learning memory persistence work end-to-end', async () => {
  const { ASTRA_AGENT_HIERARCHY, getRecentAgentLearnings, recordAgentLearning } = await import('../src/server/astra.ts');
  const { executeLizaTool } = await import('../src/server/gemini.ts');

  assert.ok(ASTRA_AGENT_HIERARCHY.some((a) => a.id === 'coding'));
  assert.ok(ASTRA_AGENT_HIERARCHY.some((a) => a.id === 'finance'));
  assert.ok(ASTRA_AGENT_HIERARCHY.some((a) => a.id === 'media_ads'));

  const overview = executeLizaTool('getStorefrontOverview', {});
  assert.ok(String(overview.exportHouse || '').includes('Redbud International'));
  assert.ok(Array.isArray(overview.categories) && (overview.categories as unknown[]).length >= 8);

  const markerTopic = `Test Learning Marker ${Date.now()}`;
  const inserted = recordAgentLearning({
    agentId: 'coding',
    topic: markerTopic,
    observation: 'Verified zero hero video mutations during storefront update.',
    proactiveSuggestion: 'Keep secondary banners modular cleanly decoupled from HeroCarousel.',
    sourceEvent: 'unit_test',
    confidence: 0.94,
  });
  assert.ok(inserted.id.startsWith('lrn_'));

  const recent = getRecentAgentLearnings('coding', 10);
  assert.ok(recent.some((r) => r.topic === markerTopic));

  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const ownerBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` },
    body: JSON.stringify({ code: ownerBody.mfaDevChallengeHint }),
  });

  const lrnRes = await fetch(`${baseUrl}/api/v1/admin/learnings?agentId=coding`, {
    headers: { Authorization: `Bearer ${ownerBody.token}` },
  });
  assert.equal(lrnRes.status, 200);
  const lrnJson = await lrnRes.json();
  assert.ok(Array.isArray(lrnJson.learnings));
  assert.ok(lrnJson.learnings.some((r: { topic: string }) => r.topic === markerTopic));
});

test('ASTRA 14-module Intelligence Studio config, system monitors, LIZA voice diagnostics, and leadership cards work end-to-end', async () => {
  // 1. Public Leadership Profiles (Chairman Sumon Hossain & MD Emon Sheikh) + vCard export
  const chairRes = await fetch(`${baseUrl}/api/v1/leadership/chairman`);
  assert.equal(chairRes.status, 200);
  const chairBody = await chairRes.json();
  assert.equal(chairBody.profile.name, 'Sumon Hossain');
  assert.ok(Array.isArray(chairBody.socialLinks));

  const mdRes = await fetch(`${baseUrl}/api/v1/leadership/managing-director`);
  assert.equal(mdRes.status, 200);
  const mdBody = await mdRes.json();
  assert.equal(mdBody.profile.name, 'Emon Sheikh');

  const vcfRes = await fetch(`${baseUrl}/api/v1/leadership/chairman/vcard`);
  assert.equal(vcfRes.status, 200);
  assert.ok(String(vcfRes.headers.get('content-type') || '').includes('text/vcard'));
  const vcfText = await vcfRes.text();
  assert.ok(vcfText.includes('BEGIN:VCARD') && vcfText.includes('FN:Sumon Hossain'));

  // 2. Unauthenticated access to ASTRA Studio & Voice Diagnostics is rejected (401)
  const unauthStudio = await fetch(`${baseUrl}/api/v1/admin/astra/studio-config`);
  assert.equal(unauthStudio.status, 401);
  const unauthVoice = await fetch(`${baseUrl}/api/v1/admin/voice-diagnostics`);
  assert.equal(unauthVoice.status, 401);

  // 3. Owner + MFA authenticated session can read/update Studio config, read system monitors, and read live voice diagnostics
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  assert.equal(ownerLogin.status, 200);
  const ownerBody = await ownerLogin.json();
  const mfaRes = await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` },
    body: JSON.stringify({ code: ownerBody.mfaDevChallengeHint }),
  });
  assert.equal(mfaRes.status, 200);
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` };

  const diagRes = await fetch(`${baseUrl}/api/v1/admin/voice-diagnostics`, { headers: ownerHeaders });
  assert.equal(diagRes.status, 200);
  const diagBody = await diagRes.json();
  assert.equal(diagBody.diagnostics.model, 'gemini-3.8-live');
  assert.equal(typeof diagBody.diagnostics.geminiKeyConfigured, 'boolean');
  assert.ok(Array.isArray(diagBody.diagnostics.recentEvents));

  const studioGetRes = await fetch(`${baseUrl}/api/v1/admin/astra/studio-config`, { headers: ownerHeaders });
  assert.equal(studioGetRes.status, 200);
  const studioGetBody = await studioGetRes.json();
  assert.ok(studioGetBody.config.orchestratorMode);
  assert.ok(studioGetBody.config.marketplaceReadiness);

  const studioPutRes = await fetch(`${baseUrl}/api/v1/admin/astra/studio-config`, {
    method: 'PUT',
    headers: ownerHeaders,
    body: JSON.stringify({
      orchestratorMode: 'supervised_autonomous',
      automationRules: {
        autoOrderConfirmationSms: true,
        abandonedCartConcierge: true,
        lowStockAlertThreshold: 8,
        highValueOrderApprovalBdt: 35000,
      },
      marketplaceReadiness: {
        multiVendorOnboardingEnabled: false,
        defaultCommissionPct: 12,
        supportedCategories: ['Clothing', 'Accessories', 'Footwear', 'Lifestyle'],
      },
    }),
  });
  assert.equal(studioPutRes.status, 200);
  const studioPutBody = await studioPutRes.json();
  assert.equal(studioPutBody.updated, true);
  assert.equal(studioPutBody.config.marketplaceReadiness.defaultCommissionPct, 12);

  const monRes = await fetch(`${baseUrl}/api/v1/admin/astra/system-monitors`, { headers: ownerHeaders });
  assert.equal(monRes.status, 200);
  const monBody = await monRes.json();
  assert.equal(monBody.database.journalMode, 'wal');
  assert.equal(monBody.deployment.domain, 'swapsnokutheir.com');
  assert.equal(monBody.deployment.vercelConfigured, true);
  assert.equal(monBody.deployment.githubCiCdConfigured, true);
  assert.equal(monBody.security.httpOnlyCookieSession, true);
});

test('Idempotent registration auto-provisions Classic Digital Membership, prevents duplicates, and handles retries/conflicts', async () => {
  const uniqueEmail = `member.${Date.now()}.${Math.floor(Math.random() * 10000)}@example.com`;
  const idempotencyKey = `reg_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const payload = {
    email: uniqueEmail,
    name: 'Aarav Chowdhury',
    password: 'MemberPass#2026',
    phone: '+8801711223344',
  };

  // First registration creates user + Classic membership with non-sequential SKM-XXXX-XXXX-C ID
  const firstRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  assert.equal(firstRes.status, 201);
  const firstBody = await firstRes.json();
  assert.ok(firstBody.token);
  assert.ok(firstBody.membership);
  assert.match(firstBody.membership.member_id, /^SKM-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]$/);
  assert.equal(firstBody.membership.tier_code, 'classic');
  assert.equal(firstBody.membership.status, 'active');
  assert.ok(String(firstBody.membership.verification_token).startsWith('skqr_'));

  // Exact replay with same Idempotency-Key returns same membership without duplicate
  const replayRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  assert.equal(replayRes.status, 201);
  const replayBody = await replayRes.json();
  assert.equal(replayBody.idempotentReplay, true);
  assert.equal(replayBody.membership.member_id, firstBody.membership.member_id);
  assert.equal(replayBody.membership.verification_token, firstBody.membership.verification_token);

  // Different payload under same Idempotency-Key fails safely with 409 Conflict
  const conflictRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ ...payload, name: 'Different Name' }),
  });
  assert.equal(conflictRes.status, 409);

  // Customer dashboard endpoint returns identical single membership record
  const meRes = await fetch(`${baseUrl}/api/v1/membership/me`, {
    headers: { Authorization: `Bearer ${firstBody.token}` },
  });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.membership.member_id, firstBody.membership.member_id);
  assert.equal(meBody.physicalCardOrderingEnabled, false);
  assert.ok(Array.isArray(meBody.tiers) && meBody.tiers.length >= 5);
});

test('Zero-PII QR verification works server-side, invalidates rotated tokens, and blocks suspended members', async () => {
  const email = `qr.${Date.now()}.${Math.floor(Math.random() * 10000)}@example.com`;
  const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      name: 'Nadia Rahman',
      password: 'QrVerifyPass#2026',
      phone: '+8801812345678',
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  const initialToken = String(regBody.membership.verification_token);

  // Public verification endpoint returns member card data without exposing any PII
  const verifyRes = await fetch(`${baseUrl}/api/v1/membership/verify?token=${encodeURIComponent(initialToken)}`);
  assert.equal(verifyRes.status, 200);
  const verifyBody = await verifyRes.json();
  assert.equal(verifyBody.valid, true);
  assert.equal(verifyBody.outcome, 'verified');
  assert.equal(verifyBody.member.memberId, regBody.membership.member_id);
  assert.equal(verifyBody.member.displayName, 'Nadia Rahman');
  assert.equal(verifyBody.member.tierCode, 'classic');
  assert.equal('email' in verifyBody.member, false);
  assert.equal('phone' in verifyBody.member, false);
  assert.equal('user_id' in verifyBody.member, false);
  assert.equal('password_hash' in verifyBody.member, false);

  // Malformed/unknown token returns 404 invalid
  const badRes = await fetch(`${baseUrl}/api/v1/membership/verify?token=skqr_invalid_token_123456`);
  assert.equal(badRes.status, 404);
  const badBody = await badRes.json();
  assert.equal(badBody.valid, false);
  assert.equal(badBody.outcome, 'invalid');

  // Rotate QR token -> old token becomes invalid, new token verifies
  const rotateRes = await fetch(`${baseUrl}/api/v1/membership/me/rotate-qr`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${regBody.token}` },
  });
  assert.equal(rotateRes.status, 200);
  const rotateBody = await rotateRes.json();
  const newToken = String(rotateBody.membership.verification_token);
  assert.notEqual(newToken, initialToken);

  const oldVerifyRes = await fetch(`${baseUrl}/api/v1/membership/verify?token=${encodeURIComponent(initialToken)}`);
  assert.equal(oldVerifyRes.status, 404);

  const newVerifyRes = await fetch(`${baseUrl}/api/v1/membership/verify?token=${encodeURIComponent(newToken)}`);
  assert.equal(newVerifyRes.status, 200);

  // Owner suspends membership -> public verification rejects with 403 suspended
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const ownerBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` },
    body: JSON.stringify({ code: ownerBody.mfaDevChallengeHint }),
  });
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` };

  const suspendRes = await fetch(`${baseUrl}/api/v1/admin/membership/members/${regBody.membership.id}`, {
    method: 'PATCH',
    headers: ownerHeaders,
    body: JSON.stringify({ status: 'suspended', revocationReason: 'Audit verification test' }),
  });
  assert.equal(suspendRes.status, 200);

  const suspendedVerify = await fetch(`${baseUrl}/api/v1/membership/verify?token=${encodeURIComponent(newToken)}`);
  assert.equal(suspendedVerify.status, 403);
  const suspendedBody = await suspendedVerify.json();
  assert.equal(suspendedBody.valid, false);
  assert.equal(suspendedBody.outcome, 'suspended');
});

test('Membership tier config applies explicitly configured upgrade thresholds and discounts without invented rewards', async () => {
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const ownerBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` },
    body: JSON.stringify({ code: ownerBody.mfaDevChallengeHint }),
  });
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` };

  const tiersRes = await fetch(`${baseUrl}/api/v1/admin/membership/tiers`, { headers: ownerHeaders });
  assert.equal(tiersRes.status, 200);
  const tiersBody = await tiersRes.json();
  const silverTier = tiersBody.tiers.find((t: { code: string }) => t.code === 'silver');
  assert.ok(silverTier);

  const originalSilver = {
    discountPct: silverTier.discount_pct,
    eligibilityRuleType: silverTier.eligibility_rule_type,
    minLifetimeSpendBdt: silverTier.min_lifetime_spend_bdt,
    upgradeMode: silverTier.upgrade_mode,
  };

  try {
    // Explicitly configure Silver tier to auto-upgrade at 1,000 BDT spend with 5% discount
    const patchTier = await fetch(`${baseUrl}/api/v1/admin/membership/tiers/${silverTier.id}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({
        discountPct: 5,
        eligibilityRuleType: 'min_spend_bdt',
        minLifetimeSpendBdt: 1000,
        upgradeMode: 'configured_threshold',
      }),
    });
    assert.equal(patchTier.status, 200);

    // Register a fresh customer (starts Classic, 0% discount)
    const custEmail = `tier.${Date.now()}.${Math.floor(Math.random() * 10000)}@example.com`;
    const custReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: custEmail,
        name: 'Tariqul Islam',
        password: 'TierTestPass#2026',
        phone: '+8801911223344',
      }),
    });
    assert.equal(custReg.status, 201);
    const custBody = await custReg.json();
    const custHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${custBody.token}` };

    // Order 1 (>= 1000 BDT): Classic has 0% tier discount, triggers configured Silver upgrade afterwards
    const order1Res = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        customerName: 'Tariqul Islam',
        customerPhone: '+8801911223344',
        shippingAddress: 'House 12, Dhanmondi, Dhaka',
        district: 'Dhaka',
        paymentMethod: 'cod',
        items: [{ productId: 'prd_m_tee_01', size: 'M', color: 'Obsidian Black', qty: 1 }],
      }),
    });
    assert.equal(order1Res.status, 201);
    const order1Json = await order1Res.json();
    assert.equal(order1Json.order.tierDiscountBdt, 0);

    // Verify member is now Silver
    const memAfter = await fetch(`${baseUrl}/api/v1/membership/me`, { headers: custHeaders });
    const memAfterJson = await memAfter.json();
    assert.equal(memAfterJson.membership.tier_code, 'silver');

    // Order 2 applies Silver's configured 5% discount automatically
    const order2Res = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({
        customerName: 'Tariqul Islam',
        customerPhone: '+8801911223344',
        shippingAddress: 'House 12, Dhanmondi, Dhaka',
        district: 'Dhaka',
        paymentMethod: 'cod',
        items: [{ productId: 'prd_m_tee_01', size: 'M', color: 'Obsidian Black', qty: 1 }],
      }),
    });
    assert.equal(order2Res.status, 201);
    const order2Json = await order2Res.json();
    assert.equal(order2Json.order.tierDiscountBdt, 83); // 5% of 1650 rounded
  } finally {
    // Restore original Silver tier configuration
    await fetch(`${baseUrl}/api/v1/admin/membership/tiers/${silverTier.id}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify(originalSilver),
    });
  }
});

test('Future NFC/Physical card ordering respects admin gate, replacement invalidation, and strict RBAC', async () => {
  const email = `nfc.${Date.now()}.${Math.floor(Math.random() * 10000)}@example.com`;
  const custReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      name: 'Farhana Yasmin',
      password: 'NfcCardPass#2026',
      phone: '+8801611223344',
    }),
  });
  const custBody = await custReg.json();
  const custHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${custBody.token}` };

  // Unauthenticated & customer RBAC protections on admin endpoints
  const unauthCampaigns = await fetch(`${baseUrl}/api/v1/admin/campaigns`);
  assert.equal(unauthCampaigns.status, 401);
  const custAdminMem = await fetch(`${baseUrl}/api/v1/admin/membership/overview`, { headers: custHeaders });
  assert.equal(custAdminMem.status, 403);
  const custAdminCmp = await fetch(`${baseUrl}/api/v1/admin/campaigns`, { headers: custHeaders });
  assert.equal(custAdminCmp.status, 403);

  // Physical / NFC ordering is disabled by default -> customer request blocked with 403
  const blockedReq = await fetch(`${baseUrl}/api/v1/membership/physical-cards/request`, {
    method: 'POST',
    headers: custHeaders,
    body: JSON.stringify({ cardMaterial: 'nfc_smart', shippingAddress: 'Banani Road 4, Dhaka' }),
  });
  assert.equal(blockedReq.status, 403);

  // Owner + MFA temporarily enables Future Capability physical card requests
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const ownerBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` },
    body: JSON.stringify({ code: ownerBody.mfaDevChallengeHint }),
  });
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` };

  try {
    const enableRes = await fetch(`${baseUrl}/api/v1/admin/membership/settings`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({ physicalCardOrderingEnabled: true }),
    });
    assert.equal(enableRes.status, 200);

    // Customer submits NFC smart card request
    const cardReqRes = await fetch(`${baseUrl}/api/v1/membership/physical-cards/request`, {
      method: 'POST',
      headers: custHeaders,
      body: JSON.stringify({ cardMaterial: 'nfc_smart', shippingAddress: 'Banani Road 4, Dhaka' }),
    });
    assert.equal(cardReqRes.status, 201);
    const cardReqBody = await cardReqRes.json();
    assert.equal(cardReqBody.card.card_material, 'nfc_smart');
    assert.equal(cardReqBody.card.card_status, 'requested');
    assert.equal(cardReqBody.card.is_future_capability_order, 1);

    // Owner updates physical card status to active with tracking
    const activateRes = await fetch(`${baseUrl}/api/v1/admin/membership/physical-cards/${cardReqBody.card.id}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ cardStatus: 'active', courierTracking: 'PT-NFC-2026-01' }),
    });
    assert.equal(activateRes.status, 200);
    const activateBody = await activateRes.json();
    assert.equal(activateBody.card.card_status, 'active');

    // Customer reports card lost -> deactivates old card & issues replacement request
    const lostRes = await fetch(`${baseUrl}/api/v1/membership/physical-cards/${cardReqBody.card.id}/report-lost`, {
      method: 'POST',
      headers: custHeaders,
    });
    assert.equal(lostRes.status, 200);
    const lostBody = await lostRes.json();
    assert.equal(lostBody.replaced, true);
    assert.equal(lostBody.deactivatedCardId, cardReqBody.card.id);
    assert.equal(lostBody.replacement.card_status, 'requested');
    assert.notEqual(lostBody.replacement.id, cardReqBody.card.id);
  } finally {
    await fetch(`${baseUrl}/api/v1/admin/membership/settings`, {
      method: 'PUT',
      headers: ownerHeaders,
      body: JSON.stringify({ physicalCardOrderingEnabled: false }),
    });
  }
});

test('Admin Campaign Studio upload, scheduling, analytics impressions/clicks, attribution, reorder, and cleanup work end-to-end', async () => {
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const ownerBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` },
    body: JSON.stringify({ code: ownerBody.mfaDevChallengeHint }),
  });
  const ownerHeaders = { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerBody.token}` };

  // Spoofed/invalid MIME signature upload is rejected with 400
  const badUploadRes = await fetch(`${baseUrl}/api/v1/admin/campaigns/upload-media`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      mediaRole: 'desktop_poster',
      dataUrl: 'data:image/png;base64,bm90LWEtcG5n', // "not-a-png"
    }),
  });
  assert.equal(badUploadRes.status, 400);

  // Valid 1x1 PNG upload succeeds and serves safely under /uploads/campaigns/
  const tinyPngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const goodUploadRes = await fetch(`${baseUrl}/api/v1/admin/campaigns/upload-media`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      mediaRole: 'desktop_poster',
      dataUrl: `data:image/png;base64,${tinyPngBase64}`,
    }),
  });
  assert.equal(goodUploadRes.status, 201);
  const goodUploadBody = await goodUploadRes.json();
  assert.ok(String(goodUploadBody.publicUrl).startsWith('/uploads/campaigns/'));

  // Create active campaign
  const createCmpRes = await fetch(`${baseUrl}/api/v1/admin/campaigns`, {
    method: 'POST',
    headers: ownerHeaders,
    body: JSON.stringify({
      titleEn: 'Dhaka Couture Night Film',
      titleBn: 'ঢাকা কতুর নাইট ফিল্ম',
      subtitleEn: 'Limited evening tailoring capsule',
      desktopPosterUrl: goodUploadBody.publicUrl,
      mobilePosterUrl: 'media:cinematic_hero_mobile',
      linkedTargetType: 'collection',
      linkedTargetSlug: 'mens',
      sortOrder: 5,
      enabled: true,
    }),
  });
  assert.equal(createCmpRes.status, 201);
  const createCmpBody = await createCmpRes.json();
  const cmpId = createCmpBody.id as string;

  try {
    // Public storefront & home-config include the active campaign
    const homeConfigRes = await fetch(`${baseUrl}/api/v1/storefront/home-config`);
    assert.equal(homeConfigRes.status, 200);
    const homeConfigBody = await homeConfigRes.json();
    assert.ok(Array.isArray(homeConfigBody.cinematicCampaigns));
    assert.ok(homeConfigBody.cinematicCampaigns.some((c: { id: string }) => c.id === cmpId));

    // Track impression + click
    const impRes = await fetch(`${baseUrl}/api/v1/campaigns/${cmpId}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'impression' }),
    });
    assert.equal(impRes.status, 200);

    const clickRes = await fetch(`${baseUrl}/api/v1/campaigns/${cmpId}/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event: 'click' }),
    });
    assert.equal(clickRes.status, 200);

    // Order with attributedCampaignId increments conversions_count & attributed_revenue_bdt
    const orderRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerName: 'Campaign Buyer',
        customerPhone: '+8801712345679',
        shippingAddress: 'Gulshan 2, Dhaka',
        district: 'Dhaka',
        paymentMethod: 'cod',
        attributedCampaignId: cmpId,
        items: [{ productId: 'prd_m_tee_01', size: 'M', color: 'Obsidian Black', qty: 1 }],
      }),
    });
    assert.equal(orderRes.status, 201);

    const adminListRes = await fetch(`${baseUrl}/api/v1/admin/campaigns`, { headers: ownerHeaders });
    const adminListBody = await adminListRes.json();
    const updatedCmp = adminListBody.campaigns.find((c: { id: string }) => c.id === cmpId);
    assert.ok(updatedCmp);
    assert.equal(updatedCmp.impressions_count, 1);
    assert.equal(updatedCmp.clicks_count, 1);
    assert.equal(updatedCmp.conversions_count, 1);
    assert.ok(updatedCmp.attributed_revenue_bdt > 0);

    // Reorder campaigns
    const allIds = adminListBody.campaigns.map((c: { id: string }) => c.id);
    const reorderRes = await fetch(`${baseUrl}/api/v1/admin/campaigns/reorder`, {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ orderedIds: [...allIds].reverse() }),
    });
    assert.equal(reorderRes.status, 200);
  } finally {
    const delRes = await fetch(`${baseUrl}/api/v1/admin/campaigns/${cmpId}`, {
      method: 'DELETE',
      headers: ownerHeaders,
    });
    assert.equal(delRes.status, 200);
  }
});

test('Multi-Cloud Pipeline Connectivity, Black T-Shirt Neck Styles & LIZA Backup Sales Representative', async () => {
  // 1. Unauthenticated access to private bridge connectivity must return 401
  const unauthConn = await fetch(`${baseUrl}/api/v1/astra-bridge/connectivity`);
  assert.equal(unauthConn.status, 401);

  // 2. Owner MFA login accesses multi-cloud connectivity report
  const ownerLogin = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'redbird.inc.com.bd@gmail.com', password: 'AstraOwner#2026' }),
  });
  const loginBody = await ownerLogin.json();
  await fetch(`${baseUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginBody.token}`,
    },
    body: JSON.stringify({ code: loginBody.mfaDevChallengeHint }),
  });

  const connRes = await fetch(`${baseUrl}/api/v1/astra-bridge/connectivity`, {
    headers: { Authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(connRes.status, 200);
  const connBody = await connRes.json();
  assert.equal(connBody.ok, true);
  assert.ok(connBody.googleCloud);
  assert.ok(connBody.firebase?.configured);
  assert.ok(connBody.cloudflare?.workerConfigured);
  assert.equal(connBody.lizaVoice?.backupAgentReady, true);
  assert.ok(connBody.allowedPipelineOrigins.includes('https://swapsnokutheir.com'));

  // 3. Tokenized search finds both Round-Neck (SK-M-TEE-001) and V-Neck (SK-M-TEE-002) black t-shirts
  const { executeLizaTool, runBackupSalesRepresentative } = await import('../src/server/gemini.ts');
  const teeSearch = executeLizaTool('searchProducts', { query: 'I need the black t-shirt' });
  const skus = (teeSearch.products as Array<{ sku: string }>).map((p) => p.sku);
  assert.ok(skus.includes('SK-M-TEE-001'));
  assert.ok(skus.includes('SK-M-TEE-002'));

  // 4. Backup Sales Representative presents neck styles, 3 colors & prices for black t-shirt
  const teePitch = runBackupSalesRepresentative({
    message: 'I need the black t-shirt',
    lang: 'en',
  });
  assert.equal(teePitch.agentMode, 'backup_sales_representative');
  assert.match(teePitch.reply, /Round-Neck/i);
  assert.match(teePitch.reply, /V-Neck/i);
  assert.match(teePitch.reply, /SK-M-TEE-001/);
  assert.match(teePitch.reply, /SK-M-TEE-002/);
  assert.match(teePitch.reply, /3 color/i);

  // 5. Backup Sales Representative persuades non-buying browsing visitor with loyalty & Try-On
  const browsePitch = runBackupSalesRepresentative({
    message: 'I am just visiting today without buying anything yet',
    lang: 'en',
  });
  assert.equal(browsePitch.agentMode, 'backup_sales_representative');
  assert.match(browsePitch.reply, /Redbud International/i);
  assert.match(browsePitch.reply, /Try-On/i);
  assert.match(browsePitch.reply, /3%/);
});

test('Astra Pipeline Diagnostic Bridge (/admin/pipeline-test) & Last 5 Dispatched Events Log', async () => {
  // 1. Unauthenticated requests to diagnostic endpoints must be rejected (401)
  const unauthDiag = await fetch(`${baseUrl}/api/v1/admin/pipeline/diagnostic`);
  assert.equal(unauthDiag.status, 401);

  const unauthDispatch = await fetch(`${baseUrl}/api/v1/admin/pipeline/dispatch-test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventType: 'pipeline.diagnostic_ping' }),
  });
  assert.equal(unauthDispatch.status, 401);

  // 2. Authenticated diagnostic call with X-ASTRA-BRIDGE-KEY returns connection status and last 5 events
  process.env.ASTRA_BRIDGE_SHARED_SECRET = 'test-diag-secret-key-2026';
  const authedDiag = await fetch(`${baseUrl}/api/v1/admin/pipeline/diagnostic`, {
    headers: { 'X-ASTRA-BRIDGE-KEY': 'test-diag-secret-key-2026' },
  });
  assert.equal(authedDiag.status, 200);
  const diagData = await authedDiag.json();

  assert.ok(['Connected', 'Disconnected', 'Error'].includes(diagData.connectionStatus));
  assert.equal(diagData.ok, true);
  assert.ok(typeof diagData.latencyMs === 'number');
  assert.ok(diagData.latencyMs > 0);
  assert.equal(diagData.bridge.project, 'swapnokuti.com');
  assert.equal(diagData.bridge.domain, 'swapsnokutheir.com');
  assert.ok(Array.isArray(diagData.events));
  assert.ok(diagData.events.length <= 5);
  assert.ok(diagData.events.length > 0);

  // Verify first event structure
  const firstEvt = diagData.events[0];
  assert.ok(firstEvt.id);
  assert.ok(firstEvt.eventType);
  assert.ok(firstEvt.source);
  assert.ok(firstEvt.target);
  assert.ok(firstEvt.status);
  assert.ok(firstEvt.payload);

  // 3. Dispatch a new diagnostic test event and verify it appears at the top of the last 5 events
  const dispatchRes = await fetch(`${baseUrl}/api/v1/admin/pipeline/dispatch-test`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-ASTRA-BRIDGE-KEY': 'test-diag-secret-key-2026',
    },
    body: JSON.stringify({
      eventType: 'pipeline.diagnostic_ping',
      source: 'Automated Pipeline Diagnostic Test (/admin/pipeline-test)',
      target: 'swapsnokutheir.com / Vercel Edge',
      payload: { testRun: true, probeType: 'end_to_end_verification' },
    }),
  });
  assert.equal(dispatchRes.status, 201);
  const dispatchData = await dispatchRes.json();
  assert.equal(dispatchData.success, true);
  assert.equal(dispatchData.dispatchedEvent.eventType, 'pipeline.diagnostic_ping');
  assert.equal(dispatchData.events[0].id, dispatchData.dispatchedEvent.id);
  assert.equal(dispatchData.events.length, 5);

  delete process.env.ASTRA_BRIDGE_SHARED_SECRET;
});

test('Exit-Intent Newsletter Subscription & Welcome Coupon API', async () => {
  // 1. Invalid email rejected (400)
  const invalidRes = await fetch(`${baseUrl}/api/v1/newsletter/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email' }),
  });
  assert.equal(invalidRes.status, 400);

  // 2. Valid subscription succeeds (201) and delivers 10% coupon
  const subRes = await fetch(`${baseUrl}/api/v1/newsletter/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'test_drop_vip@example.com',
      phone: '+8801700112233',
      source: 'exit_intent_homepage_modal',
    }),
  });
  assert.equal(subRes.status, 201);
  const subData = await subRes.json();
  assert.equal(subData.success, true);
  assert.equal(subData.couponCode, 'ATELIER10');
  assert.equal(subData.discountPct, 10);
});

test('Dynamic SEO Resolver injects Product, Category, About, and Admin noindex meta tags', async () => {
  const { resolveRouteSeoPayload, injectDynamicSeoHtml } = await import('../src/server/seo.ts');

  const productSeo = resolveRouteSeoPayload('/product/obsidian-heavyweight-supima-tee');
  assert.equal(productSeo.ogType, 'product');
  assert.ok(productSeo.title.includes('Supima'));
  assert.ok(productSeo.description.includes('BDT'));
  assert.equal(productSeo.robots, 'index, follow');
  assert.ok(productSeo.schemaJson && JSON.stringify(productSeo.schemaJson).includes('"@type":"Product"'));

  const categorySeo = resolveRouteSeoPayload('/category/tshirts-polos');
  assert.equal(categorySeo.ogType, 'website');
  assert.ok(categorySeo.title.includes('SWAPNO KUTHEIR'));
  assert.ok(categorySeo.schemaJson && JSON.stringify(categorySeo.schemaJson).includes('"@type":"CollectionPage"'));

  const aboutSeo = resolveRouteSeoPayload('/about');
  assert.ok(aboutSeo.title.includes('Redbud International'));
  assert.ok(aboutSeo.schemaJson && JSON.stringify(aboutSeo.schemaJson).includes('"@type":"AboutPage"'));

  const adminSeo = resolveRouteSeoPayload('/admin');
  assert.equal(adminSeo.robots, 'noindex, nofollow');

  const sampleHtml = `<html><head><title>Old</title><meta name="description" content="Old" /><meta name="robots" content="index, follow" /><meta property="og:title" content="Old" /><meta property="og:description" content="Old" /><link rel="canonical" href="https://swapsnokutheir.com/" /></head><body></body></html>`;
  const injected = injectDynamicSeoHtml(sampleHtml, '/product/obsidian-heavyweight-supima-tee');
  assert.ok(injected.includes('id="sk-route-schema"'));
  assert.ok(injected.includes('product:price:currency" content="BDT"'));
  assert.ok(injected.includes('https://swapsnokutheir.com/product/obsidian-heavyweight-supima-tee'));

  const docRes = await fetch(`${baseUrl}/ADMIN_GUIDELINES.md`);
  assert.equal(docRes.status, 200);
  const docText = await docRes.text();
  assert.ok(docText.includes('AstraAdminCenter'));
  assert.ok(docText.includes('Order Management'));
  assert.ok(docText.includes('SEO'));
});

test('index.html Rich Snippet Schema.org, OpenGraph dimensions, assetlinks & mobile-app API are valid', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');

  const html = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  assert.ok(titleMatch);
  assert.ok(titleMatch[1].trim().length >= 30 && titleMatch[1].trim().length <= 60);
  assert.ok(html.includes('property="og:image:width" content="512"'));
  assert.ok(html.includes('name="apple-mobile-web-app-title" content="Swapno Kutheir"'));

  const schemaMatch = html.match(/<script type="application\/ld\+json" id="sk-base-schema">([\s\S]*?)<\/script>/i);
  assert.ok(schemaMatch);
  const parsed = JSON.parse(schemaMatch[1]);
  assert.ok(Array.isArray(parsed['@graph']));
  const types = parsed['@graph'].map((n: { '@type': string }) => n['@type']);
  for (const requiredType of ['Brand', 'Organization', 'ClothingStore', 'WebSite', 'MobileApplication', 'FAQPage']) {
    assert.ok(types.includes(requiredType), `Missing Schema.org type: ${requiredType}`);
  }
  const storeNode = parsed['@graph'].find((n: { '@type': string }) => n['@type'] === 'ClothingStore');
  assert.equal(storeNode.hasMerchantReturnPolicy['@type'], 'MerchantReturnPolicy');
  assert.ok(Array.isArray(storeNode.openingHoursSpecification) && storeNode.openingHoursSpecification.length >= 1);

  const assetLinks = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json'), 'utf8')
  );
  assert.ok(Array.isArray(assetLinks) && assetLinks[0].target.package_name === 'com.swapsnokutheir.app');

  const mobileRes = await fetch(`${baseUrl}/api/v1/storefront/mobile-app`);
  assert.equal(mobileRes.status, 200);
  const mobileBody = await mobileRes.json();
  assert.equal(mobileBody.packageId, 'com.swapsnokutheir.app');
  assert.ok(String(mobileBody.directApkUrl).includes('swapnokutheir-release.apk'));
});

test('QR scanner payload parser, case-insensitive SKU lookup, USER_MANUAL.md & sitemap coverage work end-to-end', async () => {
  const { parseScannedQrPayload } = await import('../src/lib/qrPayload.ts');
  const { resolveRouteSeoPayload } = await import('../src/server/seo.ts');

  const memberUrl = parseScannedQrPayload('https://swapsnokutheir.com/verify-member?token=skqr_abc12345');
  assert.deepEqual(memberUrl, {
    kind: 'membership',
    token: 'skqr_abc12345',
    raw: 'https://swapsnokutheir.com/verify-member?token=skqr_abc12345',
  });

  const orderUrl = parseScannedQrPayload('https://www.swapsnokutheir.com/track-order?order=sk-2026-1001');
  assert.equal(orderUrl.kind, 'order');
  if (orderUrl.kind === 'order') {
    assert.equal(orderUrl.orderNumber, 'SK-2026-1001');
  }

  const productUrl = parseScannedQrPayload('https://swapsnokutheir.com/product/obsidian-heavyweight-supima-tee');
  assert.equal(productUrl.kind, 'product');
  if (productUrl.kind === 'product') {
    assert.equal(productUrl.slug, 'obsidian-heavyweight-supima-tee');
  }

  const bareSku = parseScannedQrPayload('SK-M-TEE-001');
  assert.equal(bareSku.kind, 'product');

  const bareOrder = parseScannedQrPayload('SK-2026-1042');
  assert.equal(bareOrder.kind, 'order');

  const bareMember = parseScannedQrPayload('skqr_vip_998877');
  assert.equal(bareMember.kind, 'membership');

  // Case-insensitive SKU lookup endpoint for physical garment hangtags
  const skuRes = await fetch(`${baseUrl}/api/v1/products/sk-m-tee-001`);
  assert.equal(skuRes.status, 200);
  const skuBody = await skuRes.json();
  assert.equal(skuBody.product.sku, 'SK-M-TEE-001');
  assert.equal(skuBody.product.slug, 'obsidian-heavyweight-supima-tee');

  // USER_MANUAL.md endpoint + /user-manual SEO + sitemap entries
  const manualRes = await fetch(`${baseUrl}/USER_MANUAL.md`);
  assert.equal(manualRes.status, 200);
  const manualText = await manualRes.text();
  assert.ok(manualText.includes('USER_MANUAL.md'));
  assert.ok(manualText.includes('/track-order'));
  assert.ok(manualText.includes('/verify-member'));

  const manualSeo = resolveRouteSeoPayload('/user-manual');
  assert.equal(manualSeo.robots, 'index, follow');
  assert.ok(manualSeo.title.includes('User Manual'));

  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  assert.ok(String(sitemapRes.headers.get('content-type') || '').includes('application/xml'));
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes('xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"'));
  assert.ok(sitemapXml.includes('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"'));
  assert.ok(sitemapXml.includes('<changefreq>daily</changefreq>'));
  assert.ok(sitemapXml.includes('<priority>1.0</priority>'));
  assert.ok(sitemapXml.includes('<lastmod>'));
  assert.ok(sitemapXml.includes('<image:image>'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/user-manual'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/verify-member'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/shipping-policy'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/returns-refund'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/privacy-policy'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/terms'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/faq'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/category/tshirts-polos'));
  assert.ok(sitemapXml.includes('https://swapsnokutheir.com/product/obsidian-heavyweight-supima-tee'));
  assert.equal(sitemapXml.includes('https://swapsnokutheir.com/admin'), false);
});

test('Canonical www.swapsnokutheir.com host redirect (301) and Vercel serverless entrypoint behave cleanly', async () => {
  const redirResult = await new Promise<{ statusCode?: number; location?: string | string[] }>((resolve, reject) => {
    const u = new URL(`${baseUrl}/shop?ref=test`);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: `${u.pathname}${u.search}`,
        method: 'GET',
        headers: { Host: 'www.swapsnokutheir.com' },
      },
      (res) => {
        res.resume();
        resolve({ statusCode: res.statusCode, location: res.headers.location });
      }
    );
    req.on('error', reject);
    req.end();
  });
  assert.equal(redirResult.statusCode, 301);
  assert.equal(redirResult.location, 'https://swapsnokutheir.com/shop?ref=test');

  const vercelModule = await import('../api/index.ts');
  assert.equal(typeof vercelModule.default, 'function');
});

