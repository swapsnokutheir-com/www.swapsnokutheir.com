# SWAPNO KUTHEIR (স্বপ্ন কুঠির) — Admin Dashboard Guidelines (`AstraAdminCenter`)

> **Applies to:** `/admin` (`src/components/AstraAdminCenter.tsx`) & `/admin/pipeline-test` (`src/components/PipelineDiagnosticPage.tsx`)  
> **Access Control:** Authenticated **Owner**, **Admin**, **Managing Director**, **Manager**, **Sales Manager**, or **Content Manager** roles with **MFA verification** enabled (`requireRole` + `requirePrivilegedMfa`).

---

## 1. Access, Security & Command Bar Overview

1. Navigate to **`/admin`** and sign in with your executive account (or via the Account icon in the navbar).
2. Complete the **MFA Verification Code** challenge to unlock workspace API routes. Unverified sessions return `403 MFA_REQUIRED`.
3. Every state-changing admin action (order dispatch updates, SKU/price updates, SEO changes, campaign publishing) writes an immutable trace into `audit_logs`.
4. **Top Header Controls:**
   - **Admin Guidelines (`ADMIN_GUIDELINES.md`):** Opens the interactive executive operations guide directly inside the dashboard or views this document in a new tab.
   - **Pipeline Test (`/admin/pipeline-test`):** Opens the Multi-Cloud & ASTRA Bridge Diagnostic Console to inspect Google Cloud/Gemini, Firebase Firestore, Cloudflare D1/R2, Vercel, and dispatch test bridge pings.
   - **Refresh:** Reloads live workspace telemetry, orders, inventory, inquiries, and engagement metrics from the backend.
5. **Unified Astra Command Bar:** Type natural-language operational instructions (or click preset prompts such as *"Astra, identify low-stock products"* or *"Astra, generate Facebook showcase draft"*) to dispatch structured plans to ASTRA's 19 specialized agents.

---

## 2. Order Management & Tracking Architecture (`Overview → Orders`)

### A. Primary Dashboard Tab & Sub-Tab
Open **`Overview` → `Orders (N)`** to manage all placed orders (`SK-2026-XXXX`).

### B. Order Lifecycle & Status Transitions
Each order row displays the **Order Number**, **Customer Name & District**, **Total Amount (BDT)**, **Payment Method** (`cod`, `bkash`, `nagad`, `sslcommerz`), and a live status selector backed by `PATCH /api/v1/admin/orders/:id`:

| Status | Meaning & Operational Step |
|---|---|
| `confirmed` | Default verified checkout state (all prices, discounts, coupons & BDT delivery fees computed server-side). |
| `packed` | Garments passed AQL 2.5 final check, folded, barcoded, and packaged for handover. |
| `shipped` | Handed over to courier partner with consignment tracking code attached. |
| `delivered` | Completed delivery & COD / digital settlement reconciled. |
| `cancelled` | Order cancelled and flagged in order history and audit logs. |

### C. Assigning Courier Partner & Tracking Code
1. Locate the order inside **`Overview → Orders`**.
2. Click a one-click courier preset (**`Pathao`**, **`Steadfast`**, or **`RedX`**) or type a custom logistics partner into the **Courier** input.
3. Paste the courier's **Consignment Tracking Code** into the adjacent input field.
4. Click **`Save Dispatch`** to persist `orderStatus`, `courierPartner`, and `trackingCode` immediately via `PATCH /api/v1/admin/orders/:id`.
5. Use **`Export Orders CSV`** at the top right of the Orders panel (or in Executive Summary) to download tabular order records.

### D. How Customer-Facing Tracking Works (`/track-order`)
- Once **`Save Dispatch`** completes, customers immediately see the updated 4-step fulfillment progress stepper, courier partner name, and consignment tracking code on **`/track-order`** (and in the footer **`Quick Track`** modal).
- **Privacy Masking:** Unauthenticated public lookups (`GET /api/v1/orders/track/:orderNumber`) mask buyer names, phone numbers, and street addresses. Entering the matching last 4+ digits of the customer phone number (`POST /api/v1/orders/track/verify`) or viewing while signed in as the order owner/staff unlocks the full delivery details and printable invoice (`/api/v1/orders/:orderNumber/invoice`).

---

## 3. Campaign & Promotional Controls (`Campaigns`)

Navigate to the **`Campaigns`** primary tab and choose among its 4 sub-tabs:

### A. `Social` — Channel Management & Live Engagement
- Monitor connected brand channels (`facebook`, `instagram`, `whatsapp`, plus custom platforms like TikTok), view webhook paths, inbound/outbound counts, and add or edit social handles and brand tone.

### B. `Studio` — Hero Campaigns, Storefront Ads & AI Copy
1. **Upload Content / Ad Creative to Storefront & Social:**
   - Choose target channel (**Storefront Feature Ad**, **Facebook**, **Instagram**, or **WhatsApp**), optionally link an active Export Product SKU, select or upload creative media (`/uploads/...` or preset key), enter bilingual caption/headline/CTA, and publish directly to the homepage Export Showcase & social queue (`POST /api/v1/admin/content/upload`).
2. **Cinematic Hero Campaign Films & Posters:**
   - Upload 16:9 desktop and 9:16 mobile campaign videos or poster images, set bilingual titles/eyebrows/CTAs, link target slugs, reorder slides, and monitor impressions, clicks, and attributed conversions (`cinematic_campaigns`).

### C. `Promos` — Coupons & Gift Vouchers
- Create percentage (up to 80%) or fixed BDT discount coupons (`POST /api/v1/admin/coupons`) with minimum order thresholds, usage caps, and expiry dates—validated strictly server-side during `/checkout`.

---

## 4. SEO, Storefront CMS & Institutional Branding Controls (`Campaigns → CMS`)

Open **`Campaigns` → `CMS`** to control global search metadata, homepage category Merchandising, and corporate identity:

1. **Global Company Contact, Map & SEO Settings (`PUT /api/v1/admin/seo-settings`):**
   - Edit **Brand Name**, **Official Corporate Office Address**, **Office Helpline Phone**, **Office WhatsApp**, **Official Email**, **Official Website URL**, **Map Latitude / Longitude**, **Homepage Meta Title** (`seo_title`), and **Homepage Meta Description** (`seo_description`).
   - Click **`Save Company Contact, Map & SEO Settings`** to sync updates across the storefront footer, Contact HQ page, invoices, and dynamic `<title>` / `<meta>` tags.
2. **Storefront Categories (`PATCH /api/v1/admin/categories/:id`):**
   - Manage active category names (`name_en`, `name_bn`), display order, and active flags.
   - Each `/category/:slug` route automatically injects category-specific `<title>`, `<meta name="description">`, OpenGraph/Twitter tags, Canonical URL, and Schema.org **`CollectionPage` + `ItemList` + `BreadcrumbList`** structured data.
3. **Product Page SEO (Automatic):**
   - Updating product names, BDT prices, fabrics, stock quantities, or descriptions in **`Inventory Management → Catalogue`** immediately updates both browser metadata and server-side HTML SEO injection on `/product/:slug` (**`Product` + `AggregateRating` + `Offer` + `BreadcrumbList`** JSON-LD) and `/sitemap.xml`.
4. **Leadership Digital Cards (`4. Leadership Digital Business Cards`):**
   - Maintain verified portraits, designations, bios, and contact info for `/chairman` (**Sumon Hossain**) and `/managing-director` (**Emon Sheikh**), reinforcing institutional trust on Google brand searches.
5. **Private Admin Indexing Protection:**
   - `/admin` and `/admin/pipeline-test` automatically inject `<meta name="robots" content="noindex, nofollow" />` and are disallowed in `/robots.txt`.

---

## 5. Additional Control Modules (`Inventory`, `ASTRA Studio`, `Integrations`)

- **`Inventory Management` (`Stock`, `Catalogue`, `Vendors`):** Update live stock quantities, publish/archive SKUs, create new export garments with automatic 6-month price history recording, and approve verified multi-vendor sellers.
- **`ASTRA Studio`:** Manage all 19 specialized AI agents, LIZA live voice/backup configuration, Cloudflare D1/R2 & CI/CD monitors, and storefront intelligence modules.
- **`Integration Settings` (`Pipeline`, `Sheets`, `Security`):** Configure Google Sheets catalog/order sync, check payment/courier/SMS environment readiness, inspect live ASTRA bridge diagnostics (`/admin/pipeline-test`), and review `audit_logs`.
