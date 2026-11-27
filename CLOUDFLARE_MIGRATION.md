# SWAPNO KUTHEIR (স্বপ্নকুঠির) — Automated CI/CD (GitHub -> Vercel + Cloudflare D1/R2)

```
GOOGLE AI STUDIO -> ASTRA AI DEVELOPMENT
                     |
                     v
               PRIVATE GITHUB
                     |
             AUTOMATED CI/CD (.github/workflows/ci-cd.yml)
             ┌───────┴───────┐
             v               v
          VERCEL         CLOUDFLARE
     FRONTEND + API      D1 + R2 + WORKER
             └───────┬───────┘
                     v
         SWAPNO KUTHEIR LIVE PLATFORM
                     |
                     v
              LIZA AI AGENT
```

---

## 1. Repository Files Wiring This Pipeline
- `vercel.json` + `api/index.ts`: Serves built React/Vite SPA (`dist/`) from Vercel CDN and routes `/api/*`, `/robots.txt`, and `/sitemap.xml` to Express via Vercel Serverless Function (with `/tmp/shopnokuthir.db` writable fallback and D1 REST adapter support).
- `wrangler.toml` + `cloudflare/worker.ts` + `migrations/0001_init.sql`: Manages Cloudflare D1 database schema, R2 media bucket reads/uploads (`/r2/*`, `/api/v1/r2/upload`), D1 product/tracking edge endpoints, Queues, and Cron triggers.
- `src/server/dbAdapter.ts`: Unified SQLite WAL + Cloudflare D1 REST query engine (`executeD1RestQuery`, `resolveR2MediaUrl`).
- `.github/workflows/ci-cd.yml`: Runs `npm ci` -> `npm run lint` -> `npx eslint firestore.rules` -> `npm test` -> `npm run build` on every push to `main`, then deploys to Cloudflare (`D1 migrations + wrangler deploy`) and Vercel (`vercel build --prod + vercel deploy --prebuilt --prod`).
- `AstraIntelligenceStudio.tsx` (**Module L: Automated CI/CD, Vercel & Cloudflare D1/R2 Monitor**): Shows live pipeline readiness inside `/admin` -> **ASTRA Studio**.

---

## 2. One-Time GitHub Repository Secrets Setup

Add these secrets under **Private GitHub Repo → Settings → Secrets and variables → Actions**:

| Secret Name | Purpose |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Authorizes `wrangler d1 migrations apply` & `wrangler deploy` |
| `CLOUDFLARE_ACCOUNT_ID` | Identifies your Cloudflare account |
| `CLOUDFLARE_D1_DATABASE_ID` | D1 database UUID created via `npx wrangler d1 create shopnokuthir-db` |
| `VERCEL_TOKEN` | Personal/team token from Vercel Account Settings |
| `VERCEL_ORG_ID` | `.vercel/project.json` -> `orgId` (created by `vercel link`) |
| `VERCEL_PROJECT_ID` | `.vercel/project.json` -> `projectId` (created by `vercel link`) |

---

## 3. Initial Provisioning Commands

```bash
# 1. Verify locally before pushing to Private GitHub
npm install
npm run lint
npx eslint firestore.rules
npm test
npm run build

# 2. Initialize Private GitHub remote and push
git init
git add .
git commit -m "chore: wire ASTRA CI/CD, Vercel frontend/backend & Cloudflare D1/R2 pipeline"
git branch -M main
git remote add origin https://github.com/<your-org>/<your-private-repo>.git
git push -u origin main

# 3. Provision Cloudflare D1 + R2 + Queue once
npx wrangler login
npx wrangler d1 create shopnokuthir-db
npx wrangler r2 bucket create shopnokuthir-media
npx wrangler queues create shopnokuthir-jobs

# 4. Link Vercel project and add server environment secrets
npm install -g vercel
vercel login
vercel link
vercel env add GEMINI_API_KEY production
vercel env add SESSION_SECRET production
vercel env add ASTRA_BRIDGE_SHARED_SECRET production
vercel env add CLOUDFLARE_ACCOUNT_ID production
vercel env add CLOUDFLARE_D1_DATABASE_ID production
vercel env add CLOUDFLARE_API_TOKEN production
vercel env add CLOUDFLARE_R2_PUBLIC_URL production
# If live voice WebSocket (/ws/liza-live) runs on a dedicated stateful Cloud Run / VPS origin:
# vercel env add VITE_LIZA_WS_ORIGIN production
```

---

## 4. Custom Domain DNS (`swapsnokutheir.com` / `www.shopsnowcoty.com`)
1. Point your domain nameservers to **Cloudflare**.
2. In **Cloudflare DNS**, point `@` / `www` to your Vercel edge (`cname.vercel-dns.com` / Vercel A record) or your primary origin with **SSL/TLS → Full (strict)**.
3. Route `/r2/*` and `/api/v1/d1/*` to your Cloudflare Worker route (`swapsnokutheir.com/r2/*`, `swapsnokutheir.com/api/v1/d1/*`).
4. Enable **Network → WebSockets = ON**; if running live audio WebSocket `/ws/liza-live` on a stateful Node host (Cloud Run / VPS), point `VITE_LIZA_WS_ORIGIN` (e.g., `wss://ws.swapsnokutheir.com`) to that origin.
