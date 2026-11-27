# SWAPNO KUTHEIR — Automatic Digital Membership & Tier System

## 1. Automatic & Idempotent Provisioning
- **Trigger**: When any customer registers via `POST /api/v1/auth/register` (or accesses `GET /api/v1/membership/me`), the server executes `ensureMembershipForUser()` inside a SQLite transaction (`src/server/membership.ts`).
- **Unpredictable Member IDs**: Generated via `crypto.randomBytes(8)` mapped onto a 32-character Crockford alphabet with a SHA-256 check character (`SKM-XXXX-XXXX-C`), checked against `memberships.member_id` for uniqueness. Sequential integer IDs are never used.
- **Duplicate Prevention & Retry Safety**:
  - Database enforces `UNIQUE(user_id)` and `UNIQUE(member_id)` on `memberships`.
  - `POST /api/v1/auth/register` supports the `Idempotency-Key` header backed by the `idempotency_keys` table (`scope = 'auth_register'`). Exact retries return HTTP `201` with `idempotentReplay: true` and the identical membership card; mismatched payloads on an existing key return HTTP `409 Conflict`.

## 2. Digital Membership Card & Downloads
- **Component**: `src/components/DigitalMembershipCard.tsx`
- **Design**: Matte Midnight Navy (`#0B1422`) background, Royal Navy radial depth (`#172A43`), Champagne Gold (`#D8C29A`) SK monogram and typography, Soft Bronze metadata, subtle diagonal guilloche pattern, and interactive Front/Back flip toggle.
- **Zero-PII QR Code**: Encodes only the verification URL containing an opaque revocable token (`https://<origin>/verify-member?token=skqr_...`). No email, phone number, address, or password hashes are encoded in the QR code or returned by `GET /api/v1/membership/verify`.
- **High-Resolution PNG & PDF Export** (`src/lib/membershipCardExport.ts`):
  - **PNG**: Renders 1050x660 Front & Back canvases via HTML5 Canvas (`downloadMembershipCardPng`) into a 2-up presentation PNG sheet.
  - **PDF**: Encodes high-resolution Front & Back JPEG XObjects into a native 2-page PDF 1.4 binary document (`downloadMembershipCardPdf`) with zero external PDF dependencies.

## 3. Configurable Tier System (`membership_tiers`)
Five seeded tiers (`classic` default, `silver`, `gold`, `platinum`, `black_elite`) managed in **ASTRA Studio Module P** (`src/components/MembershipStudioModule.tsx`):
- **Honest Business Rules**: Higher tiers default to `upgrade_mode = 'manual_only'`. Upgrades only trigger automatically at checkout (`evaluateConfiguredTierUpgrade`) when an administrator explicitly configures `upgrade_mode = 'configured_threshold'`, `eligibility_rule_type = 'min_spend_bdt'`, and `min_lifetime_spend_bdt`.
- **Checkout Discounts**: Active members receive their tier's `discount_pct` on orders (`POST /api/v1/orders`) only when `discount_pct > 0`.
- **Lifecycle Controls**: Administrators can adjust display name, tier assignment, expiry date (`expires_at`), or change status (`active | suspended | revoked | expired`) and rotate QR verification tokens immediately (`POST /api/v1/admin/membership/members/:id/rotate-qr`).

## 4. Public Verification Endpoint & Page
- **Route**: `/verify-member` (`src/components/MemberVerificationPage.tsx`) backed by `GET /api/v1/membership/verify?token=...`.
- Uses `crypto.timingSafeEqual` for token comparison, checks expiration/suspension/revocation state, writes an entry into `membership_verification_logs`, and returns only public card verification metadata.
