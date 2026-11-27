# IMPLEMENTATION_ROADMAP.md — AI Astra + Swapno Kutheir Continuation & Launch Plan

## 1. Completed in This Recovery Phase
1. **Window `fetch` Chrome Extension Error Guard (`index.html`)** — Hardened configurable getter/setter wrapping on both `Window.prototype.fetch` and `window.fetch` plus targeted extension error suppression so browser extensions injecting request interceptors do not crash or spam the preview console.
2. **Official Brand Crest Integration (`src/components/BrandMark.tsx`)** — Embedded `/assets/aistudio/__________________Logo_5a11e12a.png` (**স্বপ্নকুঠির ডট কম**) cleanly inside a high-contrast light crest badge paired with the monochrome luxury header.
3. **Coupons & Discount Management Engine (`migrations/0001_init.sql`, `db.ts`, `v1.ts`, `CartDrawer.tsx`, `AstraAdminCenter.tsx`)** — Added `coupons` table, seeded `ATELIER10` & `EXPORT500`, `POST /api/v1/coupons/validate`, server-side order discount calculation, and Admin CRUD UI.
4. **Admin Product Creation & Dynamic Price-History Sync (`v1.ts`, `AstraAdminCenter.tsx`)** — Added `POST /api/v1/admin/products` & `PATCH /api/v1/admin/products/:id` directly inside Section 04; editing any garment price automatically records a new checkpoint in `product_price_history`.
5. **Sales Analytics & CSV Export (`v1.ts`, `AstraAdminCenter.tsx`)** — Added `GET /api/v1/admin/analytics` computing real SQL category revenue, district delivery splits, payment mix, and top-selling SKUs, plus CSV download in Section 01.
6. **Courier Partner & Consignment Tracking (`db.ts`, `v1.ts`, `AstraAdminCenter.tsx`, `OrderTracking.tsx`)** — Added `courier_partner` & `tracking_code` persistence on `orders`, inline admin dispatch editing, and customer visibility on Order Tracking.
7. **Telegram Bot Dispatch Channel (`db.ts`, `v1.ts`, `AstraAdminCenter.tsx`, `.env.example`)** — Added `int_telegram` registry entry, `POST /api/v1/admin/telegram/dispatch` (honest `202` queue when unset; live Bot API dispatch when configured), and Section 11 dispatch UI.

---

## 2. Production Rollout Checklist (Dependency Order)

### Stage A — Owner Credentials & External API Activation (`OWNER ACTION REQUIRED`)
1. **Core AI & Session Security**
   - Configure strong `SESSION_SECRET` (32+ bytes) and verified `GEMINI_API_KEY` on the origin host.
   - Rotate seeded owner password from `AstraOwner#2026` on first production login.
2. **Bangladesh Payments (`SSLCommerz` & `bKash PGW`)**
   - Set `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD`, `SSLCOMMERZ_WEBHOOK_SECRET`, and `BKASH_APP_KEY`, `BKASH_APP_SECRET`.
   - Point payment IPN webhook to `https://swapsnokutheir.com/api/v1/webhooks/payment`.
3. **Messaging, Social & Voice Channels**
   - **Meta / Instagram:** Set `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, `INSTAGRAM_IG_USER_ID`.
   - **WhatsApp Cloud API:** Set `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` and register webhook `https://swapsnokutheir.com/api/v1/webhooks/whatsapp`.
   - **Twilio PSTN Calling:** Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` and point voice webhook to `/api/v1/webhooks/voice`.
   - **Telegram Bot:** Set `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID`.

### Stage B — Edge & Storage Infrastructure (`DEPLOYMENT PENDING`)
1. **Primary Origin (Cloud Run / VPS + Persistent Volume)**
   - Run `npm ci && npm run build && NODE_ENV=production PORT=3000 npm start`.
   - Mount persistent storage for `shopnokuthir.db` (or migrate to managed PostgreSQL with Drizzle/pg only after provisioning a live Postgres instance and migrating all 19 tables in `migrations/0001_init.sql`).
2. **Cloudflare Edge, D1, R2 & Queues (`wrangler.toml`)**
   - Provision D1 database ID (`wrangler d1 create shopnokuthir-db`), apply `migrations/0001_init.sql`, create R2 bucket `shopnokuthir-media`, create queue `shopnokuthir-jobs`, and run `npx wrangler deploy`.
   - Enable WebSockets (`wss://`) in Cloudflare Network settings for `/ws/liza-live`.
3. **Firebase & Google OAuth Domain Allowlist**
   - Confirm production domain `swapsnokutheir.com` and Cloud Run hostnames are authorized in Firebase Auth & Google OAuth Client `945971777860-97meh2ohvfhel9kc6kt856k09ip6nq26`.
4. **Git & CI Hygiene**
   - Initialize Git (`git init`), verify `.gitignore` excludes `shopnokuthir.db*`, `.env*`, `node_modules/`, and `dist/`, then set up automated CI running `npm run lint`, `npm test`, `npx tsx --test tests/firestore.rules.test.ts`, and `npm run build`.
