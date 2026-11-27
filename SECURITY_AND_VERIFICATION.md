# SWAPNO KUTHEIR — Security Architecture & Verification Audit

## 1. Access Control & Privilege Separation
- **Admin Endpoints (`/api/v1/admin/campaigns*`, `/api/v1/admin/membership*`)**: Protected by `requireRole(...)` (`CMS_MANAGER_ROLES`, `COMMERCE_MANAGER_ROLES`, `FULL_ADMIN_ROLES`) and `requirePrivilegedMfa`. Customer and unauthenticated requests return `403` and `401`, respectively.
- **Role Safety**: `POST /api/v1/auth/register` always enforces the lowest-privilege `'customer'` role and separate rate-limit buckets (`auth_register` vs `auth_login`).
- **Mutation Audit Trail**: Campaign uploads, tier edits, member revocations, QR rotations, and physical card transitions emit structured entries into `audit_logs`.

## 2. Cryptographic & Privacy Controls
- **Non-Sequential Member IDs**: `generateUniqueMemberId()` uses `crypto.randomBytes(8)` + SHA-256 check digit (`SKM-XXXX-XXXX-C`), preventing enumeration.
- **Zero-PII Verification**: QR payloads encode only a verification URL with an opaque `skqr_...` token (`crypto.randomBytes(24).toString('base64url')`). Public verification (`GET /api/v1/membership/verify`) performs constant-time validation (`crypto.timingSafeEqual`), enforces suspension/revocation/expiry checks, logs audits into `membership_verification_logs`, and never leaks `email`, `phone`, `shipping_address`, or `password_hash`.
- **Token Rotation & Revocation**: `POST /api/v1/membership/me/rotate-qr` and admin suspension (`PATCH /api/v1/admin/membership/members/:id`) immediately invalidate prior QR tokens.
- **NFC Key Hygiene**: Physical card provisioning (`generateNfcVerificationTokenHash`) stores only the SHA-256 hash (`nfc_token_hash`) and wipes it upon `deactivated` / `lost_replaced`.

## 3. Media Upload Hardening (`saveCampaignMediaUpload`)
- Enforces role-specific MIME allow-list (`video/mp4`, `video/webm`, `image/jpeg`, `image/png`, `image/webp`) and byte caps (25 MB video / 6 MB image).
- Inspects binary magic bytes (`PNG`, `JPEG`, `WebM`, `MP4 ftyp`) to block spoofed headers.
- Enforces canonical destination confinement (`targetPath.startsWith(CAMPAIGN_UPLOAD_BASE_DIR + path.sep)`) and serves `/uploads` with `X-Content-Type-Options: nosniff`.

## 4. Verification Execution Summary
- **Production Bundle**: `compile_applet` (`npm run build`) succeeded cleanly.
- **TypeScript Static Check**: `lint_applet` (`tsc --noEmit`) passed with 0 errors.
- **Firestore Security Rules**: `npx eslint firestore.rules` exited with code `0`.
- **Automated Integration Suite**: `npm run test` (`tsx --test tests/api.test.ts`) executed 21/21 end-to-end tests with 21 passing (`# pass 21, # fail 0`), verifying idempotent registration, zero-PII QR verification & rotation, tier threshold configuration, future NFC card controls, RBAC, and Campaign Video Studio upload/analytics/attribution.
