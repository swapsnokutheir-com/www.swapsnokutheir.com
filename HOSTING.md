# SWAPNO KUTHEIR (`swapsnokutheir.com`) — Production Hosting, Vercel CLI & Cloudflare Domain Guide

This application is a full-stack Node.js (`Express 5` + `WebSocket /ws/liza-live` + `better-sqlite3` WAL) + React 19 SPA with Firebase Authentication, Cloud Firestore, Full Google Workspace Suite (Sheets, Calendar, Gmail, Docs, Slides, Tasks, Forms, Contacts, Classroom), and server-side Gemini AI (LIZA Voice + Virtual Try-On + Astra Orchestrator).

---

## 1. Hosting Architecture Recommendation

Because **LIZA Live Voice** uses a persistent bidirectional WebSocket (`/ws/liza-live`) and the backend persists transactional data & agent self-learning memory in **SQLite WAL (`shopnokuthir.db`)** alongside Firebase Firestore:
- **Primary Full-Stack Origin (Recommended for Backend + WebSockets + SQLite):** Google Cloud Run (with persistent storage or GCS mount), Fly.io (persistent volume), Railway, or Ubuntu VPS (Nginx + PM2 + persistent disk for `shopnokuthir.db`).
- **Vercel Option (SPA Edge Frontend + Proxy Rewrite to Node Backend):** Deploy the built Vite frontend (`dist/`) on Vercel with rewrites for `/api/*` and `/ws/*` pointing to your persistent Node origin, **or** attach a remote database if deploying statelessly. (`better-sqlite3` local disk files & long-lived `/ws/liza-live` WebSockets do not stay stateful in ephemeral Vercel Serverless Functions.)
- **Edge & CDN Layer:** Cloudflare DNS + Proxy (`wss://` WebSockets ON, SSL/TLS `Full (strict)`) in front of `swapsnokutheir.com`.

---

## 2. Production Build & Start Commands

```bash
npm ci
npm run lint
npm test
npx tsx --test tests/firestore.rules.test.ts
npx eslint firestore.rules
npm run build
NODE_ENV=production PORT=3000 npm start
```

(`npm start` runs `node --import tsx server.ts`, serving built `dist/` assets with `immutable` cache headers, API `/api/v1/*`, and live voice WebSocket `/ws/liza-live` on port `3000`.)

---

## 3. Required Server Environment Variables (Cloud Run / VPS / Vercel)

Set these **strictly server-side** (never prefix with `VITE_`):

| Variable | Required? | Purpose |
|---|---|---|
| `NODE_ENV` | Yes | `production` |
| `PORT` | Yes | `3000` (Cloud Run sets this automatically) |
| `GEMINI_API_KEY` | **Required for AI** | Powers LIZA Live Voice (`gemini-3.8-live`), Chat (`gemini-4-hydrogen`), TTS, Transcription & Virtual Try-On |
| `SESSION_SECRET` | **Required in Prod** | Strong 32+ byte random string for session & CSRF protection |
| `SEED_OWNER_PASSWORD` | Recommended | Overrides initial Owner credential on clean boot |
| `ASTRA_BRIDGE_SHARED_SECRET` | Recommended | Private `X-ASTRA-BRIDGE-KEY` for server-to-server Astra Bridge CLI/pipeline calls |
| `ASTRA_STUDIO_ORIGIN` | Optional | Allowed CORS origin for external Astra Studio widget |
| `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWD`, `SSLCOMMERZ_WEBHOOK_SECRET` | Payment PGW | Live cards, MFS & verified payment webhook signature |
| `BKASH_APP_KEY`, `BKASH_APP_SECRET` | Payment PGW | Live bKash checkout settlement |
| `NAGAD_MERCHANT_ID`, `NAGAD_PUBLIC_KEY` | Payment PGW | Live Nagad checkout settlement |
| `SMS_GATEWAY_URL`, `SMS_GATEWAY_API_KEY`, `SMS_SENDER_ID` | Optional SMS | Live OTP & SMS campaign dispatch |
| `META_PAGE_ACCESS_TOKEN`, `META_PAGE_ID`, `INSTAGRAM_IG_USER_ID` | Optional Social | Direct Facebook Page & Instagram Graph API publishing |
| `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | Optional Messaging | Official WhatsApp Business Cloud API |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` | Optional Voice | Inbound/outbound SIP/PSTN voice calls |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Optional Alerts | Instant Owner alerts on new orders & drops |
| `PATHAO_CLIENT_ID`, `PATHAO_CLIENT_SECRET`, `STEADFAST_API_KEY`, `STEADFAST_SECRET_KEY` | Optional Courier | Automated BD courier booking |

---

## 4. Vercel CLI Setup & Environment Variable Commands

If deploying the frontend / edge router via Vercel CLI:

```bash
# 1. Install Vercel CLI globally & sign in
npm install -g vercel
vercel login

# 2. Link this project directory to your Vercel team/project
vercel link

# 3. Push sensitive server environment variables (production)
vercel env add GEMINI_API_KEY production
vercel env add SESSION_SECRET production
vercel env add SEED_OWNER_PASSWORD production
vercel env add ASTRA_BRIDGE_SHARED_SECRET production

# Optional Payment / Messaging credentials
vercel env add SSLCOMMERZ_STORE_ID production
vercel env add SSLCOMMERZ_STORE_PASSWD production
vercel env add SSLCOMMERZ_WEBHOOK_SECRET production
vercel env add BKASH_APP_KEY production
vercel env add BKASH_APP_SECRET production
vercel env add NAGAD_MERCHANT_ID production
vercel env add NAGAD_PUBLIC_KEY production

# 4. Pull env locally for verification or trigger production deploy
vercel env pull .env.local
vercel --prod
```

*(Note: Build Command = `npm run build`, Output Directory = `dist`, Install Command = `npm ci`.)*

---

## 5. Cloudflare Custom Domain DNS (`swapsnokutheir.com`)

Configure these DNS & SSL rules in your Cloudflare Dashboard:

1. **DNS Records**:
   - **Primary Node Origin (VPS IP):** `A` record `@` -> `<YOUR_SERVER_IPV4>` · **Proxied (Orange Cloud ON)**
   - **Primary Node Origin (CNAME / Cloud Run / Vercel):** `CNAME` `@` (or `www`) -> `<your-service-hostname>` · **Proxied (Orange Cloud ON)**
   - **API / WebSocket Subdomain (if splitting SPA on Vercel + Node on VPS):** `A` or `CNAME` `api` -> `<YOUR_NODE_BACKEND_HOST>` · **Proxied**
2. **SSL/TLS Settings**:
   - Encryption Mode: **Full (strict)**
   - Edge Certificates -> **Always Use HTTPS: ON**
   - **TLS 1.3: ON**
3. **Network Settings**:
   - **WebSockets: ON** (Required for `wss://swapsnokutheir.com/ws/liza-live`)
4. **Firewall / Security**:
   - Enable Cloudflare Bot Fight Mode & keep `/admin` protected behind Swapno Kutheir's Owner MFA challenge.

---

## 6. Firebase & Google Workspace OAuth Domain Checklist

Before going live on `swapsnokutheir.com`:
1. **Firebase Console -> Authentication -> Settings -> Authorized Domains:**
   Add `swapsnokutheir.com`, `www.swapsnokutheir.com`, and your Cloud Run / Vercel preview hostname.
2. **Google Cloud Console -> APIs & Services -> Credentials -> OAuth 2.0 Client (`945971777860-97meh2ohvfhel9kc6kt856k09ip6nq26`):**
   Add `https://swapsnokutheir.com` and `https://www.swapsnokutheir.com` under **Authorized JavaScript origins**.
3. **Cloud Firestore Database:**
   Configured for project `gen-lang-client-0008485044` (database ID `ai-studio-remixremixecomme-401333a0-da37-424f-ab75-f49c52cfb4e9`) with `firestore.rules`. Re-deploy anytime via `firebase deploy --only firestore:rules`.

---

## 7. Health & Smoke Verification

- `GET /api/v1/health` -> returns `{ "status": "ok", "geminiConfigured": true, ... }`
- WebSocket upgrade on `wss://swapsnokutheir.com/ws/liza-live?lang=bilingual` -> returns `{ "ready": true, "model": "gemini-3.8-live", "voiceName": "Kore" }`
