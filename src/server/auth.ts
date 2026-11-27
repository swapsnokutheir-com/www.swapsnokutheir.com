import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import { db } from './db.ts';

export type UserRole =
  | 'customer'
  | 'vendor'
  | 'affiliate'
  | 'support'
  | 'content_manager'
  | 'sales_manager'
  | 'manager'
  | 'admin'
  | 'managing_director'
  | 'owner';

export const FULL_ADMIN_ROLES: UserRole[] = ['owner', 'admin', 'managing_director'];
export const COMMERCE_MANAGER_ROLES: UserRole[] = ['owner', 'admin', 'managing_director', 'manager', 'sales_manager'];
export const CMS_MANAGER_ROLES: UserRole[] = ['owner', 'admin', 'managing_director', 'manager', 'content_manager'];
export const SUPPORT_ACCESS_ROLES: UserRole[] = [
  'owner',
  'admin',
  'managing_director',
  'manager',
  'sales_manager',
  'content_manager',
  'support',
];

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  mfa_enabled: number;
  mfa_verified: number;
  preferred_lang: 'en' | 'bn';
  phone?: string | null;
  phone_verified: number;
  credit_balance_bdt: number;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
  sessionToken?: string;
}

export function isPrivilegedStaffRole(role?: UserRole | string | null): boolean {
  return Boolean(role && SUPPORT_ACCESS_ROLES.includes(role as UserRole));
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k) result[k] = decodeURIComponent(v.join('='));
  }
  return result;
}

export function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.sk_session || null;
}

export function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const token = extractSessionToken(req);
  if (!token) {
    next();
    return;
  }

  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.role, u.mfa_enabled, u.preferred_lang, u.phone,
              COALESCE(u.phone_verified, 0) as phone_verified,
              COALESCE(u.credit_balance_bdt, 0) as credit_balance_bdt,
              s.mfa_verified, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token) as (AuthUser & { expires_at: string }) | undefined;

  if (row && new Date(row.expires_at).getTime() > Date.now()) {
    req.user = {
      id: row.id,
      email: row.email,
      name: row.name,
      role: row.role,
      mfa_enabled: row.mfa_enabled,
      mfa_verified: row.mfa_verified,
      preferred_lang: row.preferred_lang,
      phone: row.phone,
      phone_verified: Number(row.phone_verified || 0),
      credit_balance_bdt: Number(row.credit_balance_bdt || 0),
    };
    req.sessionToken = token;
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      logAudit(
        req.user.id,
        req.user.role,
        'UNAUTHORIZED_ACCESS_ATTEMPT',
        'route',
        req.originalUrl,
        { requiredRoles: allowedRoles },
        req.ip
      );
      res.status(403).json({ error: 'Insufficient permissions for this operation' });
      return;
    }
    next();
  };
}

export function requirePrivilegedMfa(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  if (
    isPrivilegedStaffRole(req.user.role) &&
    req.user.mfa_enabled === 1 &&
    req.user.mfa_verified !== 1
  ) {
    res.status(403).json({
      error: 'MFA verification required for privileged operation',
      code: 'MFA_REQUIRED',
    });
    return;
  }
  next();
}

export function logAudit(
  actorId: string | null,
  actorRole: string | null,
  action: string,
  resourceType: string,
  resourceId: string | null,
  details?: Record<string, unknown>,
  ipAddress?: string
): void {
  try {
    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, actor_role, action, resource_type, resource_id, details_json, ip_address, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `aud_${crypto.randomUUID().slice(0, 12)}`,
      actorId,
      actorRole,
      action,
      resourceType,
      resourceId,
      details ? JSON.stringify(details) : null,
      ipAddress ?? '0.0.0.0',
      new Date().toISOString()
    );
  } catch (err) {
    console.error('Failed to write audit log:', err);
  }
}

// Simple server-side sliding-window rate limiter per IP + route bucket
const rateBuckets = new Map<string, number[]>();

export function rateLimit(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${bucketName}:${req.ip || 'unknown'}`;
    const now = Date.now();
    const history = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (history.length >= maxRequests) {
      res.status(429).json({
        error: 'Rate limit exceeded. Please wait briefly before trying again.',
        retryAfterSeconds: Math.ceil(windowMs / 1000),
      });
      return;
    }
    history.push(now);
    rateBuckets.set(key, history);
    next();
  };
}
