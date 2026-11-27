import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.ts';

export interface MembershipTierRow {
  id: string;
  code: string;
  name_en: string;
  name_bn: string;
  rank_order: number;
  discount_pct: number;
  benefits_json: string;
  eligibility_rule_type: 'default_on_register' | 'manual_only' | 'min_spend_bdt';
  min_lifetime_spend_bdt: number;
  upgrade_mode: 'manual_only' | 'configured_threshold';
  validity_days: number | null;
  physical_card_eligible: number;
  card_bg_hex: string;
  card_accent_hex: string;
  card_secondary_hex: string;
  active: number;
  updated_at: string;
}

export interface MembershipRow {
  id: string;
  user_id: string;
  member_id: string;
  tier_id: string;
  display_name: string;
  status: 'active' | 'suspended' | 'revoked' | 'expired';
  verification_token: string;
  token_version: number;
  lifetime_spend_bdt: number;
  member_since: string;
  expires_at: string | null;
  revoked_at: string | null;
  revocation_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface EnrichedMembership extends MembershipRow {
  tier_code: string;
  tier_name_en: string;
  tier_name_bn: string;
  tier_rank_order: number;
  tier_discount_pct: number;
  tier_benefits: string[];
  tier_physical_card_eligible: number;
  tier_card_bg_hex: string;
  tier_card_accent_hex: string;
  tier_card_secondary_hex: string;
}

const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function computeCheckChar(raw: string): string {
  const hash = crypto.createHash('sha256').update(raw).digest();
  return CROCKFORD_ALPHABET[hash[0] % CROCKFORD_ALPHABET.length];
}

/**
 * Generates an unpredictable, non-sequential Member ID in the format:
 * SKM-<4 chars>-<4 chars>-<checksum>
 */
export function generateUniqueMemberId(): string {
  for (let attempt = 0; attempt < 12; attempt++) {
    const bytes = crypto.randomBytes(8);
    let p1 = '';
    let p2 = '';
    for (let i = 0; i < 4; i++) {
      p1 += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
      p2 += CROCKFORD_ALPHABET[bytes[i + 4] % CROCKFORD_ALPHABET.length];
    }
    const core = `${p1}${p2}`;
    const check = computeCheckChar(`SKM:${core}`);
    const candidate = `SKM-${p1}-${p2}-${check}`;
    const existing = db.prepare(`SELECT id FROM memberships WHERE member_id = ?`).get(candidate);
    if (!existing) return candidate;
  }
  throw new Error('Failed to generate unique Member ID');
}

/**
 * Generates an opaque, high-entropy, revocable QR verification token (zero PII embedded).
 */
export function generateQrVerificationToken(): string {
  return `skqr_${crypto.randomBytes(24).toString('base64url')}`;
}

export function generateNfcVerificationTokenHash(): { rawPreviewLast4: string; tokenHash: string } {
  const rawToken = `sknfc_${crypto.randomBytes(24).toString('base64url')}`;
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return {
    rawPreviewLast4: rawToken.slice(-4).toUpperCase(),
    tokenHash,
  };
}

export function resolveDefaultMembershipTier(): MembershipTierRow {
  const defaultTier = db
    .prepare(
      `SELECT * FROM membership_tiers
       WHERE active = 1 AND eligibility_rule_type = 'default_on_register'
       ORDER BY rank_order ASC LIMIT 1`
    )
    .get() as MembershipTierRow | undefined;
  if (defaultTier) return defaultTier;

  const classicTier = db
    .prepare(`SELECT * FROM membership_tiers WHERE code = 'classic' LIMIT 1`)
    .get() as MembershipTierRow | undefined;
  if (classicTier) return classicTier;

  const anyTier = db
    .prepare(`SELECT * FROM membership_tiers ORDER BY rank_order ASC LIMIT 1`)
    .get() as MembershipTierRow | undefined;
  if (!anyTier) {
    throw new Error('No membership tiers configured in database.');
  }
  return anyTier;
}

export function getEnrichedMembershipByUserId(userId: string): EnrichedMembership | null {
  const row = db
    .prepare(
      `SELECT m.*,
              t.code AS tier_code,
              t.name_en AS tier_name_en,
              t.name_bn AS tier_name_bn,
              t.rank_order AS tier_rank_order,
              t.discount_pct AS tier_discount_pct,
              t.benefits_json AS tier_benefits_json,
              t.physical_card_eligible AS tier_physical_card_eligible,
              t.card_bg_hex AS tier_card_bg_hex,
              t.card_accent_hex AS tier_card_accent_hex,
              t.card_secondary_hex AS tier_card_secondary_hex
       FROM memberships m
       JOIN membership_tiers t ON t.id = m.tier_id
       WHERE m.user_id = ?
       LIMIT 1`
    )
    .get(userId) as (MembershipRow & {
    tier_code: string;
    tier_name_en: string;
    tier_name_bn: string;
    tier_rank_order: number;
    tier_discount_pct: number;
    tier_benefits_json: string;
    tier_physical_card_eligible: number;
    tier_card_bg_hex: string;
    tier_card_accent_hex: string;
    tier_card_secondary_hex: string;
  }) | undefined;

  if (!row) return null;

  let benefits: string[] = [];
  try {
    benefits = JSON.parse(row.tier_benefits_json || '[]') as string[];
  } catch {
    benefits = [];
  }

  // Automatic status reconciliation if an expiration rule is set on the membership
  let effectiveStatus = row.status;
  if (effectiveStatus === 'active' && row.expires_at && new Date(row.expires_at).getTime() <= Date.now()) {
    effectiveStatus = 'expired';
    db.prepare(`UPDATE memberships SET status = 'expired', updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      row.id
    );
  }

  return {
    ...row,
    status: effectiveStatus,
    tier_benefits: benefits,
  };
}

/**
 * Idempotently provisions a digital membership record for a user.
 * Safe under concurrent or retried calls due to UNIQUE(user_id) constraint + catch fallback.
 */
export function ensureMembershipForUser(userId: string, displayNameOverride?: string): EnrichedMembership {
  const existing = getEnrichedMembershipByUserId(userId);
  if (existing) return existing;

  const user = db
    .prepare(`SELECT id, name, created_at FROM users WHERE id = ?`)
    .get(userId) as { id: string; name: string; created_at?: string } | undefined;

  if (!user) {
    throw new Error('Cannot provision membership for nonexistent user.');
  }

  const tier = resolveDefaultMembershipTier();
  const nowIso = new Date().toISOString();
  const memberSince = user.created_at || nowIso;
  const expiresAt =
    tier.validity_days && tier.validity_days > 0
      ? new Date(Date.now() + tier.validity_days * 24 * 3600 * 1000).toISOString()
      : null;

  const id = `mem_${crypto.randomUUID().slice(0, 12)}`;
  const memberId = generateUniqueMemberId();
  const verificationToken = generateQrVerificationToken();
  const displayName = (displayNameOverride || user.name || 'Valued Member').trim().slice(0, 80);

  try {
    db.prepare(
      `INSERT INTO memberships (
        id, user_id, member_id, tier_id, display_name, status,
        verification_token, token_version, lifetime_spend_bdt,
        member_since, expires_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, 1, 0, ?, ?, ?, ?)`
    ).run(id, userId, memberId, tier.id, displayName, verificationToken, memberSince, expiresAt, nowIso, nowIso);
  } catch (err) {
    // Handle concurrent UNIQUE(user_id) race gracefully by reading existing record
    const raced = getEnrichedMembershipByUserId(userId);
    if (raced) return raced;
    throw err;
  }

  return getEnrichedMembershipByUserId(userId)!;
}

export function rotateMemberQrToken(membershipId: string): EnrichedMembership | null {
  const row = db.prepare(`SELECT * FROM memberships WHERE id = ?`).get(membershipId) as MembershipRow | undefined;
  if (!row) return null;

  const newToken = generateQrVerificationToken();
  const nowIso = new Date().toISOString();
  db.prepare(
    `UPDATE memberships
     SET verification_token = ?, token_version = token_version + 1, updated_at = ?
     WHERE id = ?`
  ).run(newToken, nowIso, membershipId);

  return getEnrichedMembershipByUserId(row.user_id);
}

/**
 * Evaluates ONLY explicitly configured tier upgrade rules (upgrade_mode = 'configured_threshold').
 * Never invents automatic upgrades if tiers are configured as 'manual_only'.
 */
export function evaluateConfiguredTierUpgrade(userId: string, additionalSpendBdt: number): {
  upgraded: boolean;
  newTierCode?: string;
  membership: EnrichedMembership | null;
} {
  if (additionalSpendBdt <= 0) {
    return { upgraded: false, membership: getEnrichedMembershipByUserId(userId) };
  }

  const membership = getEnrichedMembershipByUserId(userId);
  if (!membership) {
    return { upgraded: false, membership: null };
  }

  const nowIso = new Date().toISOString();
  const nextSpend = Number(membership.lifetime_spend_bdt || 0) + additionalSpendBdt;
  db.prepare(`UPDATE memberships SET lifetime_spend_bdt = ?, updated_at = ? WHERE id = ?`).run(
    nextSpend,
    nowIso,
    membership.id
  );

  if (membership.status !== 'active') {
    return { upgraded: false, membership: getEnrichedMembershipByUserId(userId) };
  }

  const candidateTiers = db
    .prepare(
      `SELECT * FROM membership_tiers
       WHERE active = 1
         AND upgrade_mode = 'configured_threshold'
         AND eligibility_rule_type = 'min_spend_bdt'
         AND rank_order > ?
         AND min_lifetime_spend_bdt <= ?
       ORDER BY rank_order DESC
       LIMIT 1`
    )
    .all(membership.tier_rank_order, nextSpend) as MembershipTierRow[];

  if (candidateTiers.length === 0) {
    return { upgraded: false, membership: getEnrichedMembershipByUserId(userId) };
  }

  const targetTier = candidateTiers[0];
  const newExpiresAt =
    targetTier.validity_days && targetTier.validity_days > 0
      ? new Date(Date.now() + targetTier.validity_days * 24 * 3600 * 1000).toISOString()
      : null;

  db.prepare(
    `UPDATE memberships SET tier_id = ?, expires_at = ?, updated_at = ? WHERE id = ?`
  ).run(targetTier.id, newExpiresAt, nowIso, membership.id);

  return {
    upgraded: true,
    newTierCode: targetTier.code,
    membership: getEnrichedMembershipByUserId(userId),
  };
}

export interface VerificationResult {
  valid: boolean;
  outcome: 'verified' | 'invalid' | 'revoked' | 'suspended' | 'expired';
  verifiedAt: string;
  member?: {
    memberId: string;
    displayName: string;
    tierCode: string;
    tierNameEn: string;
    tierNameBn: string;
    status: string;
    memberSince: string;
    expiresAt: string | null;
    cardBgHex: string;
    cardAccentHex: string;
    cardSecondaryHex: string;
    benefits: string[];
  };
  message: string;
}

/**
 * Server-side cryptographic QR token verification.
 * Never returns PII (email, phone, address, password hashes, internal user_id).
 */
export function verifyMemberQrToken(
  tokenRaw: string,
  meta?: { ip?: string; userAgent?: string }
): VerificationResult {
  const token = String(tokenRaw || '').trim();
  const nowIso = new Date().toISOString();
  const tokenPrefix = token ? `${token.slice(0, 10)}...` : 'empty';

  if (!token || token.length < 16 || !token.startsWith('skqr_')) {
    db.prepare(
      `INSERT INTO membership_verification_logs (id, membership_id, member_id, token_prefix, outcome, verifier_ip, verifier_agent, verified_at)
       VALUES (?, NULL, NULL, ?, 'invalid', ?, ?, ?)`
    ).run(`mvf_${crypto.randomUUID().slice(0, 10)}`, tokenPrefix, meta?.ip || null, meta?.userAgent || null, nowIso);
    return {
      valid: false,
      outcome: 'invalid',
      verifiedAt: nowIso,
      message: 'Unrecognized or malformed SWAPNO KUTHEIR membership verification token.',
    };
  }

  const row = db
    .prepare(
      `SELECT m.*,
              t.code AS tier_code,
              t.name_en AS tier_name_en,
              t.name_bn AS tier_name_bn,
              t.benefits_json AS tier_benefits_json,
              t.card_bg_hex AS tier_card_bg_hex,
              t.card_accent_hex AS tier_card_accent_hex,
              t.card_secondary_hex AS tier_card_secondary_hex
       FROM memberships m
       JOIN membership_tiers t ON t.id = m.tier_id
       WHERE m.verification_token = ?
       LIMIT 1`
    )
    .get(token) as
    | (MembershipRow & {
        tier_code: string;
        tier_name_en: string;
        tier_name_bn: string;
        tier_benefits_json: string;
        tier_card_bg_hex: string;
        tier_card_accent_hex: string;
        tier_card_secondary_hex: string;
      })
    | undefined;

  if (!row) {
    db.prepare(
      `INSERT INTO membership_verification_logs (id, membership_id, member_id, token_prefix, outcome, verifier_ip, verifier_agent, verified_at)
       VALUES (?, NULL, NULL, ?, 'invalid', ?, ?, ?)`
    ).run(`mvf_${crypto.randomUUID().slice(0, 10)}`, tokenPrefix, meta?.ip || null, meta?.userAgent || null, nowIso);
    return {
      valid: false,
      outcome: 'invalid',
      verifiedAt: nowIso,
      message: 'Verification token is invalid or has been rotated.',
    };
  }

  // Constant-time verification check on the matched token
  const a = Buffer.from(row.verification_token, 'utf8');
  const b = Buffer.from(token, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    db.prepare(
      `INSERT INTO membership_verification_logs (id, membership_id, member_id, token_prefix, outcome, verifier_ip, verifier_agent, verified_at)
       VALUES (?, ?, ?, ?, 'invalid', ?, ?, ?)`
    ).run(`mvf_${crypto.randomUUID().slice(0, 10)}`, row.id, row.member_id, tokenPrefix, meta?.ip || null, meta?.userAgent || null, nowIso);
    return {
      valid: false,
      outcome: 'invalid',
      verifiedAt: nowIso,
      message: 'Verification token signature mismatch.',
    };
  }

  let outcome: VerificationResult['outcome'] = 'verified';
  if (row.status === 'revoked') {
    outcome = 'revoked';
  } else if (row.status === 'suspended') {
    outcome = 'suspended';
  } else if (row.status === 'expired' || (row.expires_at && new Date(row.expires_at).getTime() <= Date.now())) {
    outcome = 'expired';
    if (row.status !== 'expired') {
      db.prepare(`UPDATE memberships SET status = 'expired', updated_at = ? WHERE id = ?`).run(nowIso, row.id);
    }
  }

  db.prepare(
    `INSERT INTO membership_verification_logs (id, membership_id, member_id, token_prefix, outcome, verifier_ip, verifier_agent, verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(`mvf_${crypto.randomUUID().slice(0, 10)}`, row.id, row.member_id, tokenPrefix, outcome, meta?.ip || null, meta?.userAgent || null, nowIso);

  let benefits: string[] = [];
  try {
    benefits = JSON.parse(row.tier_benefits_json || '[]') as string[];
  } catch {
    benefits = [];
  }

  if (outcome !== 'verified') {
    return {
      valid: false,
      outcome,
      verifiedAt: nowIso,
      member: {
        memberId: row.member_id,
        displayName: row.display_name,
        tierCode: row.tier_code,
        tierNameEn: row.tier_name_en,
        tierNameBn: row.tier_name_bn,
        status: outcome,
        memberSince: row.member_since,
        expiresAt: row.expires_at,
        cardBgHex: row.tier_card_bg_hex,
        cardAccentHex: row.tier_card_accent_hex,
        cardSecondaryHex: row.tier_card_secondary_hex,
        benefits: [],
      },
      message: `Membership card is currently ${outcome}.`,
    };
  }

  return {
    valid: true,
    outcome: 'verified',
    verifiedAt: nowIso,
    member: {
      memberId: row.member_id,
      displayName: row.display_name,
      tierCode: row.tier_code,
      tierNameEn: row.tier_name_en,
      tierNameBn: row.tier_name_bn,
      status: 'active',
      memberSince: row.member_since,
      expiresAt: row.expires_at,
      cardBgHex: row.tier_card_bg_hex,
      cardAccentHex: row.tier_card_accent_hex,
      cardSecondaryHex: row.tier_card_secondary_hex,
      benefits,
    },
    message: 'Official SWAPNO KUTHEIR Digital Membership verified.',
  };
}

/**
 * Safely saves an uploaded campaign video/poster/thumbnail under public/uploads/campaigns
 * using strict MIME allow-list, size enforcement, and canonical path confinement.
 */
const CAMPAIGN_UPLOAD_BASE_DIR =
  process.env.VERCEL === '1'
    ? path.resolve('/tmp', 'uploads', 'campaigns')
    : path.resolve(process.cwd(), 'public', 'uploads', 'campaigns');

const ALLOWED_MEDIA_MIME: Record<string, { ext: string; kind: 'video' | 'image'; maxBytes: number }> = {
  'video/mp4': { ext: 'mp4', kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'video/webm': { ext: 'webm', kind: 'video', maxBytes: 25 * 1024 * 1024 },
  'image/jpeg': { ext: 'jpg', kind: 'image', maxBytes: 6 * 1024 * 1024 },
  'image/jpg': { ext: 'jpg', kind: 'image', maxBytes: 6 * 1024 * 1024 },
  'image/png': { ext: 'png', kind: 'image', maxBytes: 6 * 1024 * 1024 },
  'image/webp': { ext: 'webp', kind: 'image', maxBytes: 6 * 1024 * 1024 },
};

export function saveCampaignMediaUpload(input: {
  dataUrl: string;
  mediaRole: 'desktop_video' | 'mobile_video' | 'desktop_poster' | 'mobile_poster' | 'thumbnail';
}): { publicUrl: string; mimeType: string; sizeBytes: number } {
  const match = /^data:([a-z0-9/+.-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(input.dataUrl.trim());
  if (!match) {
    throw new Error('Invalid base64 media payload.');
  }

  const mimeType = match[1].toLowerCase();
  const spec = ALLOWED_MEDIA_MIME[mimeType];
  if (!spec) {
    throw new Error('Unsupported media format. Allowed: MP4, WebM, JPEG, PNG, WebP.');
  }

  if ((input.mediaRole === 'desktop_video' || input.mediaRole === 'mobile_video') && spec.kind !== 'video') {
    throw new Error('Campaign video slots require video/mp4 or video/webm.');
  }
  if (
    (input.mediaRole === 'desktop_poster' || input.mediaRole === 'mobile_poster' || input.mediaRole === 'thumbnail') &&
    spec.kind !== 'image'
  ) {
    throw new Error('Poster and thumbnail slots require PNG, JPEG, or WebP images.');
  }

  const buf = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  if (buf.length === 0 || buf.length > spec.maxBytes) {
    throw new Error(`Media payload exceeds size limit (${Math.round(spec.maxBytes / (1024 * 1024))} MB max).`);
  }

  // Basic magic byte verification for images & MP4/WebM
  if (mimeType === 'image/png' && !(buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)) {
    throw new Error('Corrupted or spoofed PNG file signature.');
  }
  if ((mimeType === 'image/jpeg' || mimeType === 'image/jpg') && !(buf[0] === 0xff && buf[1] === 0xd8)) {
    throw new Error('Corrupted or spoofed JPEG file signature.');
  }
  if (mimeType === 'video/webm' && !(buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3)) {
    throw new Error('Corrupted or spoofed WebM video signature.');
  }
  if (mimeType === 'video/mp4' && buf.length >= 8 && buf.subarray(4, 8).toString('ascii') !== 'ftyp') {
    throw new Error('Corrupted or spoofed MP4 video signature.');
  }

  fs.mkdirSync(CAMPAIGN_UPLOAD_BASE_DIR, { recursive: true });
  const fileName = `cmp_${input.mediaRole}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${spec.ext}`;
  const targetPath = path.resolve(CAMPAIGN_UPLOAD_BASE_DIR, fileName);

  // Strict path confinement check
  if (!targetPath.startsWith(CAMPAIGN_UPLOAD_BASE_DIR + path.sep)) {
    throw new Error('Invalid destination path outside campaign upload directory.');
  }

  fs.writeFileSync(targetPath, buf);
  return {
    publicUrl: `/uploads/campaigns/${fileName}`,
    mimeType,
    sizeBytes: buf.length,
  };
}
