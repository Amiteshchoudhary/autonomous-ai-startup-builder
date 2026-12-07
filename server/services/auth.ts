import crypto from 'node:crypto';
import type express from 'express';
import type { AuthUser, PlanFeatureFlags } from '../../shared/types.ts';
import {
  countUsers,
  createSession,
  createUserWithFreeSubscription,
  deleteSession,
  getAuthUserById,
  getUserIdBySessionHash,
  getUserRowByEmail,
} from '../saasDb.ts';

export interface AuthenticatedRequest extends express.Request {
  authUser?: AuthUser;
  authTokenHash?: string;
}

const SCRYPT_KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function registerAccount(input: {
  email: string;
  name: string;
  password: string;
}): { user: AuthUser; token: string } {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const password = input.password;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }
  if (name.length < 2 || name.length > 80) {
    throw new Error('Full name must be between 2 and 80 characters.');
  }
  if (password.length < 8 || password.length > 128) {
    throw new Error('Password must be at least 8 characters long.');
  }

  if (getUserRowByEmail(email)) {
    throw new Error('An account with this email already exists. Please sign in instead.');
  }

  const configuredAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const isFirstUser = countUsers() === 0;
  const role = isFirstUser || (configuredAdminEmail && email === configuredAdminEmail) ? 'admin' : 'user';

  const user = createUserWithFreeSubscription({
    email,
    name,
    passwordHash: hashPassword(password),
    role,
  });

  const token = generateSessionToken();
  createSession(user.id, hashSessionToken(token));
  return { user, token };
}

export function loginAccount(input: {
  email: string;
  password: string;
}): { user: AuthUser; token: string } {
  const email = input.email.trim().toLowerCase();
  const row = getUserRowByEmail(email);
  if (!row || !verifyPassword(input.password, row.password_hash)) {
    throw new Error('Invalid email or password.');
  }

  const user = getAuthUserById(row.id);
  if (!user) {
    throw new Error('Account record could not be loaded.');
  }

  const token = generateSessionToken();
  createSession(user.id, hashSessionToken(token));
  return { user, token };
}

export function logoutAccount(tokenHash?: string): void {
  if (tokenHash) {
    deleteSession(tokenHash);
  }
}

export function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    return token.length >= 16 ? token : null;
  }
  return null;
}

/**
 * Non-blocking auth middleware: attaches `req.authUser` whenever a valid Bearer token is provided.
 */
export function attachAuthUser(
  req: express.Request,
  _res: express.Response,
  next: express.NextFunction,
): void {
  const authReq = req as AuthenticatedRequest;
  const token = extractBearerToken(req);
  if (token) {
    const tokenHash = hashSessionToken(token);
    const userId = getUserIdBySessionHash(tokenHash);
    if (userId) {
      const user = getAuthUserById(userId);
      if (user) {
        authReq.authUser = user;
        authReq.authTokenHash = tokenHash;
      }
    }
  }
  next();
}

export function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    res.status(401).json({
      error: 'Please sign in to access this workspace feature.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }
  next();
}

export function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
): void {
  const authReq = req as AuthenticatedRequest;
  if (!authReq.authUser) {
    res.status(401).json({ error: 'Authentication required.', code: 'AUTH_REQUIRED' });
    return;
  }
  if (authReq.authUser.role !== 'admin') {
    res.status(403).json({
      error: 'Administrator privileges are required to access this control panel.',
      code: 'ADMIN_REQUIRED',
    });
    return;
  }
  next();
}

export type EntitlementCheckResult =
  | { allowed: true }
  | {
      allowed: false;
      status: number;
      code: 'FEATURE_LOCKED' | 'INSUFFICIENT_CREDITS' | 'SUBSCRIPTION_EXPIRED' | 'LIMIT_REACHED';
      error: string;
      upgradeRequired: boolean;
      recommendedPlan?: string;
    };

export function checkFeatureAndCredits(
  user: AuthUser,
  options: {
    requiredFeature?: keyof Omit<PlanFeatureFlags, 'highlights'>;
    creditsNeeded?: number;
    recommendedPlan?: string;
    featureLabel?: string;
  },
): EntitlementCheckResult {
  const sub = user.subscription;

  if (sub.status === 'expired' || sub.status === 'past_due') {
    if (options.requiredFeature && !sub.features[options.requiredFeature]) {
      return {
        allowed: false,
        status: 403,
        code: 'SUBSCRIPTION_EXPIRED',
        error: `Your ${sub.planName} subscription has expired. Renew or upgrade your plan to unlock ${options.featureLabel || 'this capability'}.`,
        upgradeRequired: true,
        recommendedPlan: options.recommendedPlan || 'Starter',
      };
    }
  }

  if (options.requiredFeature && !sub.features[options.requiredFeature]) {
    return {
      allowed: false,
      status: 403,
      code: 'FEATURE_LOCKED',
      error: `${options.featureLabel || 'This capability'} is not included in your current ${sub.planName} plan. Upgrade to ${options.recommendedPlan || 'Starter or Pro Builder'} to unlock it.`,
      upgradeRequired: true,
      recommendedPlan: options.recommendedPlan || 'Starter',
    };
  }

  const needed = options.creditsNeeded ?? 0;
  if (needed > 0 && sub.creditsRemaining < needed) {
    return {
      allowed: false,
      status: 402,
      code: 'INSUFFICIENT_CREDITS',
      error: `Insufficient AI credits (${sub.creditsRemaining} remaining, ${needed} required). Upgrade your plan for additional monthly credits — you will never be charged automatically.`,
      upgradeRequired: true,
      recommendedPlan: sub.planSlug === 'free' ? 'Starter' : 'Pro Builder',
    };
  }

  return { allowed: true };
}
