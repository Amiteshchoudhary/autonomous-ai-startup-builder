import crypto from 'node:crypto';
import { db } from './db.ts';
import type {
  AdminOverviewMetrics,
  AuthUser,
  BillingCycle,
  BusinessBrandingConfig,
  CustomerBusinessGatewayConfig,
  CustomerLaunchWorkspace,
  DeploymentRecord,
  GeneratedApp,
  InvoiceRecord,
  LaunchChecklistItem,
  PaymentProvider,
  PaymentTransaction,
  PlanFeatureFlags,
  SubscriptionPlan,
  SubscriptionStatus,
  UsageRecord,
  UsageSummary,
  UserRole,
  UserSubscription,
  VibeChatMessage,
  VibeCodeVersion,
  VibeProjectFile,
  VibeTestReport,
} from '../shared/types.ts';

// ============================================================================
// SCHEMA INITIALIZATION (15 SAAS TABLES + EXISTING 3 PROJECT TABLES = 18 TABLES)
// ============================================================================

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS subscription_plans (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    tagline TEXT NOT NULL,
    price_monthly_inr INTEGER NOT NULL DEFAULT 0,
    price_yearly_inr INTEGER NOT NULL DEFAULT 0,
    price_monthly_usd INTEGER NOT NULL DEFAULT 0,
    price_yearly_usd INTEGER NOT NULL DEFAULT 0,
    monthly_credits INTEGER NOT NULL DEFAULT 25,
    max_projects INTEGER NOT NULL DEFAULT 2,
    max_vibe_apps INTEGER NOT NULL DEFAULT 1,
    features_json TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL UNIQUE,
    plan_id TEXT NOT NULL,
    billing_cycle TEXT NOT NULL DEFAULT 'monthly',
    status TEXT NOT NULL DEFAULT 'active',
    provider TEXT NOT NULL DEFAULT 'sandbox',
    provider_customer_id TEXT,
    provider_subscription_id TEXT,
    current_period_start TEXT NOT NULL,
    current_period_end TEXT NOT NULL,
    credits_remaining INTEGER NOT NULL DEFAULT 25,
    credits_total INTEGER NOT NULL DEFAULT 25,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    billing_cycle TEXT NOT NULL,
    provider TEXT NOT NULL,
    provider_order_id TEXT NOT NULL,
    provider_payment_id TEXT,
    amount_inr INTEGER NOT NULL DEFAULT 0,
    amount_usd INTEGER NOT NULL DEFAULT 0,
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_method TEXT NOT NULL DEFAULT 'upi',
    status TEXT NOT NULL DEFAULT 'created',
    signature_verified INTEGER NOT NULL DEFAULT 0,
    refund_status TEXT NOT NULL DEFAULT 'none',
    failure_reason TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS webhook_events (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    event_id TEXT NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    processed_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id TEXT PRIMARY KEY,
    invoice_number TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    payment_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    billing_cycle TEXT NOT NULL,
    amount_display TEXT NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'paid',
    issued_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS usage_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    project_id TEXT,
    action_type TEXT NOT NULL,
    credits_cost INTEGER NOT NULL DEFAULT 0,
    tokens_used INTEGER NOT NULL DEFAULT 0,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS generated_apps (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_id TEXT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    framework TEXT NOT NULL DEFAULT 'HTML5 + Modern CSS + Vanilla JS',
    active_version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS vibe_files (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_id TEXT NOT NULL,
    path TEXT NOT NULL,
    language TEXT NOT NULL,
    content TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES generated_apps(id) ON DELETE CASCADE,
    UNIQUE(app_id, path)
  );

  CREATE TABLE IF NOT EXISTS vibe_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_id TEXT NOT NULL,
    version_number INTEGER NOT NULL,
    summary TEXT NOT NULL,
    prompt TEXT NOT NULL,
    files_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES generated_apps(id) ON DELETE CASCADE,
    UNIQUE(app_id, version_number)
  );

  CREATE TABLE IF NOT EXISTS vibe_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    app_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    modified_files_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES generated_apps(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS test_reports (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL,
    passed_count INTEGER NOT NULL DEFAULT 0,
    failed_count INTEGER NOT NULL DEFAULT 0,
    warning_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    cases_json TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES generated_apps(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS deployment_records (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    environment TEXT NOT NULL DEFAULT 'production',
    status TEXT NOT NULL,
    preview_url TEXT,
    production_url TEXT,
    custom_domain TEXT,
    ssl_status TEXT NOT NULL DEFAULT 'not_configured',
    env_keys_json TEXT NOT NULL DEFAULT '[]',
    logs_json TEXT NOT NULL DEFAULT '[]',
    confirmed_by_user INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES generated_apps(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS customer_integrations (
    project_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    branding_json TEXT NOT NULL,
    business_gateway_json TEXT NOT NULL,
    business_gateway_secret_enc TEXT,
    checklist_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(provider_order_id);
  CREATE INDEX IF NOT EXISTS idx_usage_user ON usage_records(user_id, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_apps_user ON generated_apps(user_id, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_deployments_user ON deployment_records(user_id, created_at DESC);
`);

// ============================================================================
// SEED CONFIGURABLE SUBSCRIPTION PLANS (DATABASE-DRIVEN, ADMIN EDITABLE)
// ============================================================================

const DEFAULT_PLANS: Array<{
  id: string;
  slug: string;
  name: string;
  tagline: string;
  priceMonthlyInr: number;
  priceYearlyInr: number;
  priceMonthlyUsd: number;
  priceYearlyUsd: number;
  monthlyCredits: number;
  maxProjects: number;
  maxVibeApps: number;
  sortOrder: number;
  features: PlanFeatureFlags;
}> = [
  {
    id: 'plan_free',
    slug: 'free',
    name: 'Free Explorer',
    tagline: 'Validate your first startup idea with core AI intelligence',
    priceMonthlyInr: 0,
    priceYearlyInr: 0,
    priceMonthlyUsd: 0,
    priceYearlyUsd: 0,
    monthlyCredits: 25,
    maxProjects: 2,
    maxVibeApps: 0,
    sortOrder: 1,
    features: {
      canRunCompetitorResearch: false,
      canRunFeasibility: false,
      canRunMvpArchitecture: false,
      canAccessVibeStudio: false,
      canRunAutomatedTests: false,
      canUseLaunchCenter: false,
      canDeploy: false,
      canTeamCollaborate: false,
      prioritySupport: false,
      highlights: [
        'Up to 2 startup projects',
        '25 monthly AI credits',
        'Idea Expansion & Basic Market Research',
        'Basic startup reports & JSON export',
      ],
    },
  },
  {
    id: 'plan_starter',
    slug: 'starter',
    name: 'Starter',
    tagline: 'Full 8-agent research + AI Vibe Coding Studio for solo builders',
    priceMonthlyInr: 1499,
    priceYearlyInr: 14390,
    priceMonthlyUsd: 19,
    priceYearlyUsd: 182,
    monthlyCredits: 180,
    maxProjects: 8,
    maxVibeApps: 6,
    sortOrder: 2,
    features: {
      canRunCompetitorResearch: true,
      canRunFeasibility: true,
      canRunMvpArchitecture: true,
      canAccessVibeStudio: true,
      canRunAutomatedTests: true,
      canUseLaunchCenter: true,
      canDeploy: false,
      canTeamCollaborate: false,
      prioritySupport: false,
      highlights: [
        'Up to 8 startup projects & 6 Vibe Studio apps',
        '180 monthly AI credits',
        'Full 8-agent LangGraph research & pitch deck',
        'AI Vibe Coding Studio + Sandboxed Live Preview',
        'Automated Code Validation & Launch Branding',
      ],
    },
  },
  {
    id: 'plan_pro',
    slug: 'pro',
    name: 'Pro Builder',
    tagline: 'End-to-end startup launch with live cloud deployment & QA',
    priceMonthlyInr: 4999,
    priceYearlyInr: 47990,
    priceMonthlyUsd: 59,
    priceYearlyUsd: 566,
    monthlyCredits: 750,
    maxProjects: 30,
    maxVibeApps: 25,
    sortOrder: 3,
    features: {
      canRunCompetitorResearch: true,
      canRunFeasibility: true,
      canRunMvpArchitecture: true,
      canAccessVibeStudio: true,
      canRunAutomatedTests: true,
      canUseLaunchCenter: true,
      canDeploy: true,
      canTeamCollaborate: false,
      prioritySupport: true,
      highlights: [
        'Up to 30 startup projects & 25 Vibe Studio apps',
        '750 monthly AI credits & priority Gemini execution',
        'Full Vibe Coding IDE + Version Snapshots + Auto-Fix',
        'Business Launch Center & Customer Payment Gateway',
        'One-Click Vercel / Netlify Deployment + ZIP Export',
      ],
    },
  },
  {
    id: 'plan_founder',
    slug: 'founder',
    name: 'Founder / Business',
    tagline: 'Studio-scale quotas, team collaboration & commercial launch suite',
    priceMonthlyInr: 12999,
    priceYearlyInr: 124790,
    priceMonthlyUsd: 149,
    priceYearlyUsd: 1430,
    monthlyCredits: 3000,
    maxProjects: 150,
    maxVibeApps: 100,
    sortOrder: 4,
    features: {
      canRunCompetitorResearch: true,
      canRunFeasibility: true,
      canRunMvpArchitecture: true,
      canAccessVibeStudio: true,
      canRunAutomatedTests: true,
      canUseLaunchCenter: true,
      canDeploy: true,
      canTeamCollaborate: true,
      prioritySupport: true,
      highlights: [
        '150 startup projects & 100 Vibe Studio apps',
        '3,000 monthly AI credits & highest throughput',
        'Multi-provider Deployment & Custom Domain SSL guide',
        'Dedicated Customer Business Payment Gateway Sandbox',
        'Team Collaboration Controls & Priority Support',
      ],
    },
  },
];

function seedPlansIfNeeded(): void {
  const existing = db.prepare(`SELECT COUNT(*) as cnt FROM subscription_plans`).get() as {
    cnt: number;
  };
  if (existing.cnt > 0) return;

  const now = new Date().toISOString();
  const stmt = db.prepare(`
    INSERT INTO subscription_plans (
      id, slug, name, tagline,
      price_monthly_inr, price_yearly_inr, price_monthly_usd, price_yearly_usd,
      monthly_credits, max_projects, max_vibe_apps, features_json, is_active, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);

  const tx = db.transaction(() => {
    for (const p of DEFAULT_PLANS) {
      stmt.run(
        p.id,
        p.slug,
        p.name,
        p.tagline,
        p.priceMonthlyInr,
        p.priceYearlyInr,
        p.priceMonthlyUsd,
        p.priceYearlyUsd,
        p.monthlyCredits,
        p.maxProjects,
        p.maxVibeApps,
        JSON.stringify(p.features),
        p.sortOrder,
        now,
      );
    }
  });
  tx();
}

seedPlansIfNeeded();

// ============================================================================
// INTERNAL HELPERS & ENCRYPTION FOR CUSTOMER BUSINESS GATEWAY SECRETS
// ============================================================================

function getEncryptionKey(): Buffer {
  const seed =
    process.env.CUSTOMER_SECRETS_KEY ||
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.GEMINI_API_KEY ||
    'startup-builder-local-encryption-seed';
  return crypto.createHash('sha256').update(seed).digest();
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(blob: string | null): string | null {
  if (!blob) return null;
  try {
    const [ivHex, tagHex, dataHex] = blob.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex'),
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ============================================================================
// SUBSCRIPTION PLANS DAO
// ============================================================================

interface PlanRow {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  price_monthly_inr: number;
  price_yearly_inr: number;
  price_monthly_usd: number;
  price_yearly_usd: number;
  monthly_credits: number;
  max_projects: number;
  max_vibe_apps: number;
  features_json: string;
  is_active: number;
  sort_order: number;
  updated_at: string;
}

function mapPlan(row: PlanRow): SubscriptionPlan {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    priceMonthlyInr: row.price_monthly_inr,
    priceYearlyInr: row.price_yearly_inr,
    priceMonthlyUsd: row.price_monthly_usd,
    priceYearlyUsd: row.price_yearly_usd,
    monthlyCredits: row.monthly_credits,
    maxProjects: row.max_projects,
    maxVibeApps: row.max_vibe_apps,
    features: safeJsonParse<PlanFeatureFlags>(row.features_json, DEFAULT_PLANS[0].features),
    isActive: row.is_active === 1,
    updatedAt: row.updated_at,
  };
}

export function listSubscriptionPlans(includeInactive = false): SubscriptionPlan[] {
  const rows = includeInactive
    ? (db
        .prepare(`SELECT * FROM subscription_plans ORDER BY sort_order ASC`)
        .all() as PlanRow[])
    : (db
        .prepare(`SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC`)
        .all() as PlanRow[]);
  return rows.map(mapPlan);
}

export function getPlanById(planId: string): SubscriptionPlan | null {
  const row = db
    .prepare(`SELECT * FROM subscription_plans WHERE id = ? OR slug = ?`)
    .get(planId, planId) as PlanRow | undefined;
  return row ? mapPlan(row) : null;
}

export function updateSubscriptionPlan(
  planId: string,
  updates: Partial<{
    name: string;
    tagline: string;
    priceMonthlyInr: number;
    priceYearlyInr: number;
    priceMonthlyUsd: number;
    priceYearlyUsd: number;
    monthlyCredits: number;
    maxProjects: number;
    maxVibeApps: number;
    features: PlanFeatureFlags;
    isActive: boolean;
  }>,
): SubscriptionPlan | null {
  const existing = getPlanById(planId);
  if (!existing) return null;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE subscription_plans
     SET name = ?, tagline = ?,
         price_monthly_inr = ?, price_yearly_inr = ?,
         price_monthly_usd = ?, price_yearly_usd = ?,
         monthly_credits = ?, max_projects = ?, max_vibe_apps = ?,
         features_json = ?, is_active = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    updates.name ?? existing.name,
    updates.tagline ?? existing.tagline,
    updates.priceMonthlyInr ?? existing.priceMonthlyInr,
    updates.priceYearlyInr ?? existing.priceYearlyInr,
    updates.priceMonthlyUsd ?? existing.priceMonthlyUsd,
    updates.priceYearlyUsd ?? existing.priceYearlyUsd,
    updates.monthlyCredits ?? existing.monthlyCredits,
    updates.maxProjects ?? existing.maxProjects,
    updates.maxVibeApps ?? existing.maxVibeApps,
    JSON.stringify(updates.features ?? existing.features),
    updates.isActive === undefined ? (existing.isActive ? 1 : 0) : updates.isActive ? 1 : 0,
    now,
    existing.id,
  );

  return getPlanById(existing.id);
}

// ============================================================================
// USERS, SESSIONS & SUBSCRIPTIONS DAO
// ============================================================================

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

interface SubRow {
  id: string;
  user_id: string;
  plan_id: string;
  billing_cycle: BillingCycle;
  status: SubscriptionStatus;
  provider: PaymentProvider;
  provider_customer_id: string | null;
  provider_subscription_id: string | null;
  current_period_start: string;
  current_period_end: string;
  credits_remaining: number;
  credits_total: number;
  updated_at: string;
}

export function countUsers(): number {
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM users`).get() as { cnt: number };
  return row.cnt;
}

export function getUserRowByEmail(email: string): UserRow | null {
  const row = db
    .prepare(`SELECT * FROM users WHERE lower(email) = lower(?)`)
    .get(email.trim()) as UserRow | undefined;
  return row ?? null;
}

export function getUserRowById(userId: string): UserRow | null {
  const row = db.prepare(`SELECT * FROM users WHERE id = ?`).get(userId) as UserRow | undefined;
  return row ?? null;
}

export function createUserWithFreeSubscription(input: {
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
}): AuthUser {
  const userId = crypto.randomUUID();
  const subId = crypto.randomUUID();
  const now = new Date();
  const nowIso = now.toISOString();
  const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const freePlan = getPlanById('plan_free') || listSubscriptionPlans(true)[0];

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(userId, input.email.trim().toLowerCase(), input.name.trim(), input.passwordHash, input.role, nowIso);

    db.prepare(
      `INSERT INTO subscriptions (
         id, user_id, plan_id, billing_cycle, status, provider,
         current_period_start, current_period_end, credits_remaining, credits_total, updated_at
       ) VALUES (?, ?, ?, 'monthly', 'active', 'sandbox', ?, ?, ?, ?, ?)`,
    ).run(
      subId,
      userId,
      freePlan.id,
      nowIso,
      periodEnd,
      freePlan.monthlyCredits,
      freePlan.monthlyCredits,
      nowIso,
    );
  });
  tx();

  return getAuthUserById(userId)!;
}

export function createSession(userId: string, tokenHash: string, ttlDays = 14): void {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(
    `INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`,
  ).run(tokenHash, userId, expiresAt, now.toISOString());
}

export function getUserIdBySessionHash(tokenHash: string): string | null {
  const row = db
    .prepare(`SELECT user_id, expires_at FROM sessions WHERE token_hash = ?`)
    .get(tokenHash) as { user_id: string; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return null;
  }
  return row.user_id;
}

export function deleteSession(tokenHash: string): void {
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
}

export function getUserSubscription(userId: string): UserSubscription {
  let sub = db
    .prepare(`SELECT * FROM subscriptions WHERE user_id = ?`)
    .get(userId) as SubRow | undefined;

  const freePlan = getPlanById('plan_free') || listSubscriptionPlans(true)[0];

  if (!sub) {
    const now = new Date();
    const end = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO subscriptions (
         id, user_id, plan_id, billing_cycle, status, provider,
         current_period_start, current_period_end, credits_remaining, credits_total, updated_at
       ) VALUES (?, ?, ?, 'monthly', 'active', 'sandbox', ?, ?, ?, ?, ?)`,
    ).run(id, userId, freePlan.id, now.toISOString(), end, freePlan.monthlyCredits, freePlan.monthlyCredits, now.toISOString());
    sub = db.prepare(`SELECT * FROM subscriptions WHERE user_id = ?`).get(userId) as SubRow;
  }

  let plan = getPlanById(sub.plan_id) || freePlan;
  let effectiveStatus: SubscriptionStatus = sub.status;

  // Enforce automatic expiration check on paid plans
  if (
    plan.slug !== 'free' &&
    effectiveStatus === 'active' &&
    new Date(sub.current_period_end).getTime() < Date.now()
  ) {
    effectiveStatus = 'expired';
    db.prepare(`UPDATE subscriptions SET status = 'expired', updated_at = ? WHERE id = ?`).run(
      new Date().toISOString(),
      sub.id,
    );
  }

  const effectivePlan = effectiveStatus === 'active' ? plan : freePlan;

  return {
    id: sub.id,
    userId: sub.user_id,
    planId: plan.id,
    planSlug: plan.slug,
    planName: plan.name,
    billingCycle: sub.billing_cycle,
    status: effectiveStatus,
    provider: sub.provider,
    providerCustomerId: sub.provider_customer_id,
    providerSubscriptionId: sub.provider_subscription_id,
    currentPeriodStart: sub.current_period_start,
    currentPeriodEnd: sub.current_period_end,
    creditsRemaining: effectiveStatus === 'active' ? sub.credits_remaining : Math.min(sub.credits_remaining, freePlan.monthlyCredits),
    creditsTotal: sub.credits_total,
    maxProjects: effectivePlan.maxProjects,
    maxVibeApps: effectivePlan.maxVibeApps,
    features: effectivePlan.features,
  };
}

export function getAuthUserById(userId: string): AuthUser | null {
  const row = getUserRowById(userId);
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    createdAt: row.created_at,
    subscription: getUserSubscription(row.id),
  };
}

export function activateUserPlan(input: {
  userId: string;
  planId: string;
  billingCycle: BillingCycle;
  provider: PaymentProvider;
  providerSubscriptionId?: string | null;
  status?: SubscriptionStatus;
  customCredits?: number;
}): UserSubscription {
  const plan = getPlanById(input.planId);
  if (!plan) {
    throw new Error('Subscription plan not found.');
  }
  const now = new Date();
  const durationDays = input.billingCycle === 'yearly' ? 365 : 30;
  const end = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();
  const credits = input.customCredits ?? plan.monthlyCredits;
  const status = input.status ?? 'active';

  // Ensure subscription row exists
  getUserSubscription(input.userId);

  db.prepare(
    `UPDATE subscriptions
     SET plan_id = ?, billing_cycle = ?, status = ?, provider = ?,
         provider_subscription_id = ?, current_period_start = ?, current_period_end = ?,
         credits_remaining = ?, credits_total = ?, updated_at = ?
     WHERE user_id = ?`,
  ).run(
    plan.id,
    input.billingCycle,
    status,
    input.provider,
    input.providerSubscriptionId ?? null,
    now.toISOString(),
    end,
    credits,
    credits,
    now.toISOString(),
    input.userId,
  );

  return getUserSubscription(input.userId);
}

export function updateSubscriptionStatus(
  userId: string,
  status: SubscriptionStatus,
  periodEndOverride?: string,
): UserSubscription {
  getUserSubscription(userId);
  const now = new Date().toISOString();
  if (periodEndOverride) {
    db.prepare(
      `UPDATE subscriptions SET status = ?, current_period_end = ?, updated_at = ? WHERE user_id = ?`,
    ).run(status, periodEndOverride, now, userId);
  } else {
    db.prepare(`UPDATE subscriptions SET status = ?, updated_at = ? WHERE user_id = ?`).run(
      status,
      now,
      userId,
    );
  }
  return getUserSubscription(userId);
}

export function adminUpdateUserAccount(
  userId: string,
  updates: {
    role?: UserRole;
    planId?: string;
    status?: SubscriptionStatus;
    creditsRemaining?: number;
  },
): AuthUser | null {
  const user = getUserRowById(userId);
  if (!user) return null;

  if (updates.role) {
    db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(updates.role, userId);
  }

  const sub = getUserSubscription(userId);
  if (updates.planId && updates.planId !== sub.planId) {
    activateUserPlan({
      userId,
      planId: updates.planId,
      billingCycle: sub.billingCycle,
      provider: sub.provider,
      status: updates.status ?? 'active',
      customCredits: updates.creditsRemaining,
    });
  } else {
    if (updates.status) {
      updateSubscriptionStatus(userId, updates.status);
    }
    if (typeof updates.creditsRemaining === 'number' && Number.isFinite(updates.creditsRemaining)) {
      const clamped = Math.max(0, Math.round(updates.creditsRemaining));
      db.prepare(
        `UPDATE subscriptions
         SET credits_remaining = ?, credits_total = MAX(credits_total, ?), updated_at = ?
         WHERE user_id = ?`,
      ).run(clamped, clamped, new Date().toISOString(), userId);
    }
  }

  return getAuthUserById(userId);
}

// ============================================================================
// USAGE METERING & CREDIT LEDGER
// ============================================================================

export function deductCreditsAndRecordUsage(input: {
  userId: string;
  projectId?: string | null;
  actionType: string;
  creditsCost: number;
  tokensUsed?: number;
  metadata?: Record<string, unknown>;
}): { ok: boolean; creditsRemaining: number } {
  const cost = Math.max(0, Math.round(input.creditsCost));
  const tokens = Math.max(0, Math.round(input.tokensUsed ?? 0));
  const now = new Date().toISOString();

  const tx = db.transaction(() => {
    const sub = getUserSubscription(input.userId);
    if (sub.creditsRemaining < cost) {
      return { ok: false, creditsRemaining: sub.creditsRemaining };
    }
    const nextCredits = sub.creditsRemaining - cost;
    db.prepare(
      `UPDATE subscriptions SET credits_remaining = ?, updated_at = ? WHERE user_id = ?`,
    ).run(nextCredits, now, input.userId);

    db.prepare(
      `INSERT INTO usage_records (user_id, project_id, action_type, credits_cost, tokens_used, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      input.userId,
      input.projectId ?? null,
      input.actionType,
      cost,
      tokens,
      JSON.stringify(input.metadata ?? {}),
      now,
    );
    return { ok: true, creditsRemaining: nextCredits };
  });

  return tx();
}

export function recordUsageOnly(input: {
  userId: string;
  projectId?: string | null;
  actionType: string;
  creditsCost?: number;
  tokensUsed?: number;
  metadata?: Record<string, unknown>;
}): void {
  db.prepare(
    `INSERT INTO usage_records (user_id, project_id, action_type, credits_cost, tokens_used, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    input.userId,
    input.projectId ?? null,
    input.actionType,
    input.creditsCost ?? 0,
    input.tokensUsed ?? 0,
    JSON.stringify(input.metadata ?? {}),
    new Date().toISOString(),
  );
}

export function getUserUsageSummary(userId: string): UsageSummary {
  const rows = db
    .prepare(`SELECT * FROM usage_records WHERE user_id = ? ORDER BY id DESC LIMIT 100`)
    .all(userId) as Array<{
    id: number;
    user_id: string;
    project_id: string | null;
    action_type: string;
    credits_cost: number;
    tokens_used: number;
    metadata_json: string;
    created_at: string;
  }>;

  const totals = db
    .prepare(
      `SELECT
         COUNT(*) as total_events,
         COALESCE(SUM(credits_cost), 0) as total_credits,
         COALESCE(SUM(tokens_used), 0) as total_tokens,
         COALESCE(SUM(CASE WHEN action_type IN ('agent_run','pipeline_run','revision_run') THEN 1 ELSE 0 END), 0) as agent_runs,
         COALESCE(SUM(CASE WHEN action_type IN ('market_search','market_research','competitor_analysis') THEN 1 ELSE 0 END), 0) as market_searches,
         COALESCE(SUM(CASE WHEN action_type IN ('vibe_generate','vibe_chat') THEN 1 ELSE 0 END), 0) as vibe_builds,
         COALESCE(SUM(CASE WHEN action_type = 'vibe_test' THEN 1 ELSE 0 END), 0) as test_runs,
         COALESCE(SUM(CASE WHEN action_type = 'deployment' THEN 1 ELSE 0 END), 0) as deployments
       FROM usage_records WHERE user_id = ?`,
    )
    .get(userId) as {
    total_events: number;
    total_credits: number;
    total_tokens: number;
    agent_runs: number;
    market_searches: number;
    vibe_builds: number;
    test_runs: number;
    deployments: number;
  };

  const recentRecords: UsageRecord[] = rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    projectId: r.project_id,
    actionType: r.action_type,
    creditsCost: r.credits_cost,
    tokensUsed: r.tokens_used,
    metadata: safeJsonParse<Record<string, unknown>>(r.metadata_json, {}),
    createdAt: r.created_at,
  }));

  return {
    totalPrompts: totals.total_events,
    totalAgentRuns: totals.agent_runs,
    totalMarketSearches: totals.market_searches,
    totalVibeBuilds: totals.vibe_builds,
    totalTestRuns: totals.test_runs,
    totalDeployments: totals.deployments,
    totalCreditsConsumed: totals.total_credits,
    totalTokensUsed: totals.total_tokens,
    recentRecords,
  };
}

// ============================================================================
// PAYMENTS, WEBHOOK IDEMPOTENCY & INVOICES DAO
// ============================================================================

interface PaymentRow {
  id: string;
  user_id: string;
  user_email?: string;
  plan_id: string;
  plan_name: string;
  billing_cycle: BillingCycle;
  provider: PaymentProvider;
  provider_order_id: string;
  provider_payment_id: string | null;
  amount_inr: number;
  amount_usd: number;
  currency: 'INR' | 'USD';
  payment_method: string;
  status: 'created' | 'verified' | 'failed' | 'refunded';
  signature_verified: number;
  refund_status: 'none' | 'requested' | 'processed';
  failure_reason: string | null;
  created_at: string;
}

function mapPayment(r: PaymentRow): PaymentTransaction {
  return {
    id: r.id,
    userId: r.user_id,
    userEmail: r.user_email,
    planId: r.plan_id,
    planName: r.plan_name,
    billingCycle: r.billing_cycle,
    provider: r.provider,
    providerOrderId: r.provider_order_id,
    providerPaymentId: r.provider_payment_id,
    amountInr: r.amount_inr,
    amountUsd: r.amount_usd,
    currency: r.currency,
    paymentMethod: r.payment_method,
    status: r.status,
    signatureVerified: r.signature_verified === 1,
    refundStatus: r.refund_status,
    failureReason: r.failure_reason,
    createdAt: r.created_at,
  };
}

export function createPaymentRecord(input: {
  userId: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  provider: PaymentProvider;
  providerOrderId: string;
  amountInr: number;
  amountUsd: number;
  currency: 'INR' | 'USD';
  paymentMethod: string;
}): PaymentTransaction {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO payments (
       id, user_id, plan_id, plan_name, billing_cycle, provider, provider_order_id,
       amount_inr, amount_usd, currency, payment_method, status, signature_verified, refund_status, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'created', 0, 'none', ?)`,
  ).run(
    id,
    input.userId,
    input.planId,
    input.planName,
    input.billingCycle,
    input.provider,
    input.providerOrderId,
    input.amountInr,
    input.amountUsd,
    input.currency,
    input.paymentMethod,
    now,
  );
  return getPaymentByOrderId(input.providerOrderId)!;
}

export function getPaymentByOrderId(orderId: string): PaymentTransaction | null {
  const row = db
    .prepare(`SELECT * FROM payments WHERE provider_order_id = ?`)
    .get(orderId) as PaymentRow | undefined;
  return row ? mapPayment(row) : null;
}

export function getPaymentById(paymentId: string): PaymentTransaction | null {
  const row = db
    .prepare(`SELECT * FROM payments WHERE id = ?`)
    .get(paymentId) as PaymentRow | undefined;
  return row ? mapPayment(row) : null;
}

export function markPaymentVerified(input: {
  orderId: string;
  providerPaymentId: string;
  paymentMethod?: string;
}): { payment: PaymentTransaction; invoice: InvoiceRecord } {
  const existing = getPaymentByOrderId(input.orderId);
  if (!existing) throw new Error('Payment order not found.');

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE payments
     SET status = 'verified', provider_payment_id = ?, signature_verified = 1,
         payment_method = COALESCE(?, payment_method), failure_reason = NULL
     WHERE provider_order_id = ?`,
  ).run(input.providerPaymentId, input.paymentMethod ?? null, input.orderId);

  // Create invoice idempotently
  const existingInv = db
    .prepare(`SELECT * FROM invoices WHERE payment_id = ?`)
    .get(existing.id) as
    | {
        id: string;
        invoice_number: string;
        user_id: string;
        payment_id: string;
        plan_name: string;
        billing_cycle: BillingCycle;
        amount_display: string;
        currency: 'INR' | 'USD';
        status: 'paid' | 'refunded' | 'void';
        issued_at: string;
      }
    | undefined;

  let invoice: InvoiceRecord;
  if (existingInv) {
    invoice = {
      id: existingInv.id,
      invoiceNumber: existingInv.invoice_number,
      userId: existingInv.user_id,
      paymentId: existingInv.payment_id,
      planName: existingInv.plan_name,
      billingCycle: existingInv.billing_cycle,
      amountDisplay: existingInv.amount_display,
      currency: existingInv.currency,
      status: existingInv.status,
      issuedAt: existingInv.issued_at,
    };
  } else {
    const invId = crypto.randomUUID();
    const invNumber = `INV-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const amountDisplay =
      existing.currency === 'INR'
        ? `₹${existing.amountInr.toLocaleString('en-IN')}`
        : `$${existing.amountUsd.toLocaleString('en-US')}`;
    db.prepare(
      `INSERT INTO invoices (id, invoice_number, user_id, payment_id, plan_name, billing_cycle, amount_display, currency, status, issued_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?)`,
    ).run(
      invId,
      invNumber,
      existing.userId,
      existing.id,
      existing.planName,
      existing.billingCycle,
      amountDisplay,
      existing.currency,
      now,
    );
    invoice = {
      id: invId,
      invoiceNumber: invNumber,
      userId: existing.userId,
      paymentId: existing.id,
      planName: existing.planName,
      billingCycle: existing.billingCycle,
      amountDisplay,
      currency: existing.currency,
      status: 'paid',
      issuedAt: now,
    };
  }

  return { payment: getPaymentByOrderId(input.orderId)!, invoice };
}

export function markPaymentFailed(orderId: string, reason: string): PaymentTransaction | null {
  db.prepare(
    `UPDATE payments SET status = 'failed', failure_reason = ? WHERE provider_order_id = ?`,
  ).run(reason, orderId);
  return getPaymentByOrderId(orderId);
}

export function markPaymentRefunded(paymentId: string): PaymentTransaction | null {
  const existing = getPaymentById(paymentId);
  if (!existing) return null;
  db.prepare(
    `UPDATE payments SET status = 'refunded', refund_status = 'processed' WHERE id = ?`,
  ).run(paymentId);
  db.prepare(`UPDATE invoices SET status = 'refunded' WHERE payment_id = ?`).run(paymentId);
  return getPaymentById(paymentId);
}

export function recordWebhookEventIfNew(input: {
  provider: string;
  eventId: string;
  eventType: string;
  payload: unknown;
}): boolean {
  const existing = db
    .prepare(`SELECT id FROM webhook_events WHERE event_id = ?`)
    .get(input.eventId);
  if (existing) return false;
  db.prepare(
    `INSERT INTO webhook_events (id, provider, event_id, event_type, payload_json, processed_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(
    crypto.randomUUID(),
    input.provider,
    input.eventId,
    input.eventType,
    JSON.stringify(input.payload),
    new Date().toISOString(),
  );
  return true;
}

export function listUserPayments(userId: string): PaymentTransaction[] {
  const rows = db
    .prepare(`SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`)
    .all(userId) as PaymentRow[];
  return rows.map(mapPayment);
}

export function listUserInvoices(userId: string): InvoiceRecord[] {
  const rows = db
    .prepare(`SELECT * FROM invoices WHERE user_id = ? ORDER BY issued_at DESC LIMIT 50`)
    .all(userId) as Array<{
    id: string;
    invoice_number: string;
    user_id: string;
    payment_id: string;
    plan_name: string;
    billing_cycle: BillingCycle;
    amount_display: string;
    currency: 'INR' | 'USD';
    status: 'paid' | 'refunded' | 'void';
    issued_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    invoiceNumber: r.invoice_number,
    userId: r.user_id,
    paymentId: r.payment_id,
    planName: r.plan_name,
    billingCycle: r.billing_cycle,
    amountDisplay: r.amount_display,
    currency: r.currency,
    status: r.status,
    issuedAt: r.issued_at,
  }));
}

// ============================================================================
// VIBE CODING STUDIO DAO (GENERATED APPS, FILES, VERSIONS, CHAT, TEST REPORTS)
// ============================================================================

export function countUserVibeApps(userId: string): number {
  const row = db
    .prepare(`SELECT COUNT(*) as cnt FROM generated_apps WHERE user_id = ?`)
    .get(userId) as { cnt: number };
  return row.cnt;
}

export function createGeneratedApp(input: {
  userId: string;
  projectId?: string | null;
  name: string;
  description: string;
  framework: string;
  prompt: string;
  files: Array<{ path: string; language: string; content: string }>;
  assistantSummary: string;
}): GeneratedApp {
  const appId = crypto.randomUUID();
  const now = new Date().toISOString();
  const normalizedFiles: VibeProjectFile[] = input.files.map((f) => ({
    path: f.path.replace(/^\/+/, ''),
    language: f.language,
    content: f.content,
    updatedAt: now,
  }));

  const tx = db.transaction(() => {
    db.prepare(
      `INSERT INTO generated_apps (id, user_id, project_id, name, description, framework, active_version, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    ).run(
      appId,
      input.userId,
      input.projectId ?? null,
      input.name.trim(),
      input.description.trim(),
      input.framework.trim(),
      now,
      now,
    );

    const fileStmt = db.prepare(
      `INSERT INTO vibe_files (app_id, path, language, content, updated_at) VALUES (?, ?, ?, ?, ?)`,
    );
    for (const f of normalizedFiles) {
      fileStmt.run(appId, f.path, f.language, f.content, now);
    }

    db.prepare(
      `INSERT INTO vibe_versions (app_id, version_number, summary, prompt, files_json, created_at)
       VALUES (?, 1, ?, ?, ?, ?)`,
    ).run(appId, 'Initial AI-generated application', input.prompt, JSON.stringify(normalizedFiles), now);

    db.prepare(
      `INSERT INTO vibe_messages (app_id, role, content, modified_files_json, created_at)
       VALUES (?, 'user', ?, '[]', ?)`,
    ).run(appId, input.prompt, now);

    db.prepare(
      `INSERT INTO vibe_messages (app_id, role, content, modified_files_json, created_at)
       VALUES (?, 'assistant', ?, ?, ?)`,
    ).run(
      appId,
      input.assistantSummary,
      JSON.stringify(normalizedFiles.map((f) => f.path)),
      now,
    );
  });
  tx();

  return getGeneratedApp(appId, input.userId)!;
}

export function listUserGeneratedApps(userId: string): GeneratedApp[] {
  const rows = db
    .prepare(`SELECT id FROM generated_apps WHERE user_id = ? ORDER BY updated_at DESC`)
    .all(userId) as Array<{ id: string }>;
  return rows
    .map((r) => getGeneratedApp(r.id, userId))
    .filter((a): a is GeneratedApp => Boolean(a));
}

export function getGeneratedApp(appId: string, userId: string): GeneratedApp | null {
  const row = db
    .prepare(`SELECT * FROM generated_apps WHERE id = ? AND user_id = ?`)
    .get(appId, userId) as
    | {
        id: string;
        user_id: string;
        project_id: string | null;
        name: string;
        description: string;
        framework: string;
        active_version: number;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;

  const fileRows = db
    .prepare(`SELECT path, language, content, updated_at FROM vibe_files WHERE app_id = ? ORDER BY path ASC`)
    .all(appId) as Array<{ path: string; language: string; content: string; updated_at: string }>;

  const verRows = db
    .prepare(`SELECT * FROM vibe_versions WHERE app_id = ? ORDER BY version_number DESC LIMIT 25`)
    .all(appId) as Array<{
    id: number;
    app_id: string;
    version_number: number;
    summary: string;
    prompt: string;
    files_json: string;
    created_at: string;
  }>;

  const msgRows = db
    .prepare(`SELECT * FROM vibe_messages WHERE app_id = ? ORDER BY id ASC LIMIT 100`)
    .all(appId) as Array<{
    id: number;
    app_id: string;
    role: 'user' | 'assistant';
    content: string;
    modified_files_json: string;
    created_at: string;
  }>;

  const testRow = db
    .prepare(`SELECT * FROM test_reports WHERE app_id = ? ORDER BY created_at DESC LIMIT 1`)
    .get(appId) as
    | {
        id: string;
        app_id: string;
        status: 'passed' | 'failed';
        passed_count: number;
        failed_count: number;
        warning_count: number;
        duration_ms: number;
        cases_json: string;
        summary: string;
        created_at: string;
      }
    | undefined;

  const files: VibeProjectFile[] = fileRows.map((f) => ({
    path: f.path,
    language: f.language,
    content: f.content,
    updatedAt: f.updated_at,
  }));

  const versions: VibeCodeVersion[] = verRows.map((v) => ({
    id: v.id,
    appId: v.app_id,
    versionNumber: v.version_number,
    summary: v.summary,
    prompt: v.prompt,
    files: safeJsonParse<VibeProjectFile[]>(v.files_json, []),
    createdAt: v.created_at,
  }));

  const messages: VibeChatMessage[] = msgRows.map((m) => ({
    id: m.id,
    appId: m.app_id,
    role: m.role,
    content: m.content,
    modifiedFiles: safeJsonParse<string[]>(m.modified_files_json, []),
    createdAt: m.created_at,
  }));

  const latestTestReport: VibeTestReport | null = testRow
    ? {
        id: testRow.id,
        appId: testRow.app_id,
        status: testRow.status,
        passedCount: testRow.passed_count,
        failedCount: testRow.failed_count,
        warningCount: testRow.warning_count,
        durationMs: testRow.duration_ms,
        cases: safeJsonParse(testRow.cases_json, []),
        summary: testRow.summary,
        createdAt: testRow.created_at,
      }
    : null;

  return {
    id: row.id,
    userId: row.user_id,
    projectId: row.project_id,
    name: row.name,
    description: row.description,
    framework: row.framework,
    activeVersion: row.active_version,
    files,
    versions,
    messages,
    latestTestReport,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function applyVibeAppUpdate(input: {
  appId: string;
  userId: string;
  summary: string;
  prompt: string;
  updatedFiles: Array<{ path: string; language: string; content: string }>;
  deletePaths?: string[];
  assistantReply?: string;
  recordChat?: boolean;
}): GeneratedApp {
  const existing = getGeneratedApp(input.appId, input.userId);
  if (!existing) throw new Error('Application not found.');

  const now = new Date().toISOString();
  const nextVersion = existing.activeVersion + 1;
  const modifiedPaths: string[] = [];

  const tx = db.transaction(() => {
    if (input.deletePaths && input.deletePaths.length > 0) {
      const delStmt = db.prepare(`DELETE FROM vibe_files WHERE app_id = ? AND path = ?`);
      for (const p of input.deletePaths) {
        delStmt.run(input.appId, p.replace(/^\/+/, ''));
        modifiedPaths.push(p.replace(/^\/+/, ''));
      }
    }

    const upsertStmt = db.prepare(`
      INSERT INTO vibe_files (app_id, path, language, content, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(app_id, path) DO UPDATE SET
        language = excluded.language,
        content = excluded.content,
        updated_at = excluded.updated_at
    `);

    for (const f of input.updatedFiles) {
      const cleanPath = f.path.replace(/^\/+/, '');
      upsertStmt.run(input.appId, cleanPath, f.language, f.content, now);
      if (!modifiedPaths.includes(cleanPath)) {
        modifiedPaths.push(cleanPath);
      }
    }

    const allFiles = db
      .prepare(`SELECT path, language, content, updated_at FROM vibe_files WHERE app_id = ? ORDER BY path ASC`)
      .all(input.appId) as Array<{
      path: string;
      language: string;
      content: string;
      updated_at: string;
    }>;

    const snapshotFiles: VibeProjectFile[] = allFiles.map((f) => ({
      path: f.path,
      language: f.language,
      content: f.content,
      updatedAt: f.updated_at,
    }));

    db.prepare(
      `INSERT INTO vibe_versions (app_id, version_number, summary, prompt, files_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(input.appId, nextVersion, input.summary, input.prompt, JSON.stringify(snapshotFiles), now);

    db.prepare(
      `UPDATE generated_apps SET active_version = ?, updated_at = ? WHERE id = ? AND user_id = ?`,
    ).run(nextVersion, now, input.appId, input.userId);

    if (input.recordChat) {
      db.prepare(
        `INSERT INTO vibe_messages (app_id, role, content, modified_files_json, created_at)
         VALUES (?, 'user', ?, '[]', ?)`,
      ).run(input.appId, input.prompt, now);

      db.prepare(
        `INSERT INTO vibe_messages (app_id, role, content, modified_files_json, created_at)
         VALUES (?, 'assistant', ?, ?, ?)`,
      ).run(
        input.appId,
        input.assistantReply || input.summary,
        JSON.stringify(modifiedPaths),
        now,
      );
    }
  });
  tx();

  return getGeneratedApp(input.appId, input.userId)!;
}

export function restoreVibeVersion(
  appId: string,
  userId: string,
  versionNumber: number,
): GeneratedApp {
  const existing = getGeneratedApp(appId, userId);
  if (!existing) throw new Error('Application not found.');
  const target = existing.versions.find((v) => v.versionNumber === versionNumber);
  if (!target) throw new Error(`Version v${versionNumber} not found.`);

  const now = new Date().toISOString();
  const nextVersion = existing.activeVersion + 1;

  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM vibe_files WHERE app_id = ?`).run(appId);
    const ins = db.prepare(
      `INSERT INTO vibe_files (app_id, path, language, content, updated_at) VALUES (?, ?, ?, ?, ?)`,
    );
    for (const f of target.files) {
      ins.run(appId, f.path, f.language, f.content, now);
    }

    db.prepare(
      `INSERT INTO vibe_versions (app_id, version_number, summary, prompt, files_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      appId,
      nextVersion,
      `Restored snapshot from v${versionNumber}`,
      `Rollback to v${versionNumber}`,
      JSON.stringify(target.files),
      now,
    );

    db.prepare(`UPDATE generated_apps SET active_version = ?, updated_at = ? WHERE id = ?`).run(
      nextVersion,
      now,
      appId,
    );
  });
  tx();

  return getGeneratedApp(appId, userId)!;
}

export function deleteGeneratedApp(appId: string, userId: string): boolean {
  const res = db
    .prepare(`DELETE FROM generated_apps WHERE id = ? AND user_id = ?`)
    .run(appId, userId);
  return res.changes > 0;
}

export function saveVibeTestReport(report: VibeTestReport, userId: string): VibeTestReport {
  db.prepare(
    `INSERT INTO test_reports (id, app_id, user_id, status, passed_count, failed_count, warning_count, duration_ms, cases_json, summary, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    report.id,
    report.appId,
    userId,
    report.status,
    report.passedCount,
    report.failedCount,
    report.warningCount,
    report.durationMs,
    JSON.stringify(report.cases),
    report.summary,
    report.createdAt,
  );
  return report;
}

// ============================================================================
// BUSINESS LAUNCH CENTER & DEPLOYMENTS DAO
// ============================================================================

function defaultBranding(projectTitle: string): BusinessBrandingConfig {
  return {
    businessName: projectTitle || 'My Startup',
    tagline: 'Built for modern teams with speed and precision',
    primaryColor: '#CA8A04',
    secondaryColor: '#15803D',
    accentColor: '#BE185D',
    typographyHeading: 'Plus Jakarta Sans',
    typographyBody: 'Inter',
    logoConcept: `Geometric emblem combining the initial of ${projectTitle || 'your brand'} with a clean ascending grid`,
    heroHeadline: `Launch ${projectTitle || 'Your Product'} Faster`,
    heroSubheadline: 'Streamlined workflows, instant insights, and commercial-grade reliability from day one.',
    valueBullets: [
      'Instant onboarding with zero technical friction',
      'Built-in analytics and operational readiness',
      'Secure payment collection and customer support flows',
    ],
  };
}

function defaultGateway(): CustomerBusinessGatewayConfig {
  return {
    provider: 'none',
    mode: 'sandbox',
    merchantName: '',
    publicKeyMasked: '',
    hasSecretConfigured: false,
    webhookConfigured: false,
    lastSandboxTestStatus: 'untested',
    lastSandboxTestAt: null,
    lastSandboxOrderId: null,
  };
}

function defaultChecklist(): LaunchChecklistItem[] {
  return [
    {
      id: 'chk_brand',
      category: 'Operations',
      title: 'Finalize Brand Identity & Landing Copy',
      completed: false,
      guidance: 'Generate or customize your brand colors, tagline, and hero messaging.',
    },
    {
      id: 'chk_qa',
      category: 'Performance',
      title: 'Pass Automated Vibe Studio QA Validation',
      completed: false,
      guidance: 'Run Test My Application inside Vibe Studio with 0 failed syntax or security checks.',
    },
    {
      id: 'chk_gateway',
      category: 'Payments',
      title: 'Connect & Verify Business Payment Gateway (Sandbox)',
      completed: false,
      guidance: 'Connect your own Razorpay or Stripe merchant keys and run a sandbox checkout verification.',
    },
    {
      id: 'chk_ssl',
      category: 'Security',
      title: 'Configure Custom Domain & HTTPS/SSL Certificate',
      completed: false,
      guidance: 'Attach your production domain on Vercel/Netlify and confirm automated TLS certificate issuance.',
    },
    {
      id: 'chk_legal',
      category: 'Legal',
      title: 'Publish Privacy Policy, Terms & Refund Policy',
      completed: false,
      guidance: 'Required by Razorpay, Stripe, and app stores before enabling live customer charges.',
    },
    {
      id: 'chk_support',
      category: 'Operations',
      title: 'Set Up Customer Support Email & Onboarding Funnel',
      completed: false,
      guidance: 'Configure support@yourdomain.com and verify transactional welcome emails.',
    },
  ];
}

export function getOrCreateLaunchWorkspace(
  projectId: string,
  userId: string,
  projectTitle = 'My Startup',
): CustomerLaunchWorkspace {
  let row = db
    .prepare(`SELECT * FROM customer_integrations WHERE project_id = ? AND user_id = ?`)
    .get(projectId, userId) as
    | {
        project_id: string;
        user_id: string;
        branding_json: string;
        business_gateway_json: string;
        checklist_json: string;
        updated_at: string;
      }
    | undefined;

  if (!row) {
    const now = new Date().toISOString();
    const branding = defaultBranding(projectTitle);
    const gateway = defaultGateway();
    const checklist = defaultChecklist();
    db.prepare(
      `INSERT INTO customer_integrations (project_id, user_id, branding_json, business_gateway_json, checklist_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(
      projectId,
      userId,
      JSON.stringify(branding),
      JSON.stringify(gateway),
      JSON.stringify(checklist),
      now,
    );
    row = db
      .prepare(`SELECT * FROM customer_integrations WHERE project_id = ? AND user_id = ?`)
      .get(projectId, userId) as typeof row;
  }

  return {
    projectId,
    branding: safeJsonParse(row!.branding_json, defaultBranding(projectTitle)),
    businessGateway: safeJsonParse(row!.business_gateway_json, defaultGateway()),
    checklist: safeJsonParse(row!.checklist_json, defaultChecklist()),
    deployments: listUserDeployments(userId),
    updatedAt: row!.updated_at,
  };
}

export function updateLaunchBranding(
  projectId: string,
  userId: string,
  branding: BusinessBrandingConfig,
): CustomerLaunchWorkspace {
  getOrCreateLaunchWorkspace(projectId, userId, branding.businessName);
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE customer_integrations SET branding_json = ?, updated_at = ? WHERE project_id = ? AND user_id = ?`,
  ).run(JSON.stringify(branding), now, projectId, userId);
  return getOrCreateLaunchWorkspace(projectId, userId, branding.businessName);
}

export function updateLaunchChecklist(
  projectId: string,
  userId: string,
  checklist: LaunchChecklistItem[],
): CustomerLaunchWorkspace {
  getOrCreateLaunchWorkspace(projectId, userId);
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE customer_integrations SET checklist_json = ?, updated_at = ? WHERE project_id = ? AND user_id = ?`,
  ).run(JSON.stringify(checklist), now, projectId, userId);
  return getOrCreateLaunchWorkspace(projectId, userId);
}

export function updateCustomerBusinessGateway(input: {
  projectId: string;
  userId: string;
  config: CustomerBusinessGatewayConfig;
  rawSecret?: string;
}): CustomerLaunchWorkspace {
  getOrCreateLaunchWorkspace(input.projectId, input.userId);
  const now = new Date().toISOString();
  if (input.rawSecret !== undefined && input.rawSecret.trim().length > 0) {
    const enc = encryptSecret(input.rawSecret.trim());
    db.prepare(
      `UPDATE customer_integrations
       SET business_gateway_json = ?, business_gateway_secret_enc = ?, updated_at = ?
       WHERE project_id = ? AND user_id = ?`,
    ).run(JSON.stringify(input.config), enc, now, input.projectId, input.userId);
  } else {
    db.prepare(
      `UPDATE customer_integrations
       SET business_gateway_json = ?, updated_at = ?
       WHERE project_id = ? AND user_id = ?`,
    ).run(JSON.stringify(input.config), now, input.projectId, input.userId);
  }
  return getOrCreateLaunchWorkspace(input.projectId, input.userId);
}

export function getCustomerBusinessGatewaySecret(projectId: string, userId: string): string | null {
  const row = db
    .prepare(
      `SELECT business_gateway_secret_enc FROM customer_integrations WHERE project_id = ? AND user_id = ?`,
    )
    .get(projectId, userId) as { business_gateway_secret_enc: string | null } | undefined;
  return decryptSecret(row?.business_gateway_secret_enc ?? null);
}

interface DeploymentRow {
  id: string;
  app_id: string;
  user_id: string;
  provider: DeploymentRecord['provider'];
  environment: DeploymentRecord['environment'];
  status: DeploymentRecord['status'];
  preview_url: string | null;
  production_url: string | null;
  custom_domain: string | null;
  ssl_status: DeploymentRecord['sslStatus'];
  env_keys_json: string;
  logs_json: string;
  confirmed_by_user: number;
  created_at: string;
}

function mapDeployment(r: DeploymentRow): DeploymentRecord {
  return {
    id: r.id,
    appId: r.app_id,
    userId: r.user_id,
    provider: r.provider,
    environment: r.environment,
    status: r.status,
    previewUrl: r.preview_url,
    productionUrl: r.production_url,
    customDomain: r.custom_domain,
    sslStatus: r.ssl_status,
    envKeys: safeJsonParse<string[]>(r.env_keys_json, []),
    logs: safeJsonParse<string[]>(r.logs_json, []),
    confirmedByUser: r.confirmed_by_user === 1,
    createdAt: r.created_at,
  };
}

export function insertDeploymentRecord(rec: DeploymentRecord): DeploymentRecord {
  db.prepare(
    `INSERT INTO deployment_records (
       id, app_id, user_id, provider, environment, status,
       preview_url, production_url, custom_domain, ssl_status,
       env_keys_json, logs_json, confirmed_by_user, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    rec.id,
    rec.appId,
    rec.userId,
    rec.provider,
    rec.environment,
    rec.status,
    rec.previewUrl,
    rec.productionUrl,
    rec.customDomain,
    rec.sslStatus,
    JSON.stringify(rec.envKeys),
    JSON.stringify(rec.logs),
    rec.confirmedByUser ? 1 : 0,
    rec.createdAt,
  );
  return rec;
}

export function listUserDeployments(userId: string): DeploymentRecord[] {
  const rows = db
    .prepare(`SELECT * FROM deployment_records WHERE user_id = ? ORDER BY created_at DESC LIMIT 30`)
    .all(userId) as DeploymentRow[];
  return rows.map(mapDeployment);
}

export function rollbackDeploymentRecord(depId: string, userId: string): DeploymentRecord | null {
  const row = db
    .prepare(`SELECT * FROM deployment_records WHERE id = ? AND user_id = ?`)
    .get(depId, userId) as DeploymentRow | undefined;
  if (!row) return null;
  const logs = safeJsonParse<string[]>(row.logs_json, []);
  logs.push(`[${new Date().toISOString()}] Deployment rolled back by founder.`);
  db.prepare(
    `UPDATE deployment_records SET status = 'rolled_back', logs_json = ? WHERE id = ? AND user_id = ?`,
  ).run(JSON.stringify(logs), depId, userId);
  const updated = db
    .prepare(`SELECT * FROM deployment_records WHERE id = ?`)
    .get(depId) as DeploymentRow;
  return mapDeployment(updated);
}

// ============================================================================
// ADMIN OVERVIEW AGGREGATION (PRIVACY-SAFE: NEVER EXPOSES PRIVATE CODE OR SECRETS)
// ============================================================================

export function getAdminOverviewMetrics(): AdminOverviewMetrics {
  const userRows = db
    .prepare(`SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC LIMIT 200`)
    .all() as Array<{ id: string; email: string; name: string; role: UserRole; created_at: string }>;

  const users = userRows.map((u) => {
    const sub = getUserSubscription(u.id);
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      planName: sub.planName,
      planSlug: sub.planSlug,
      subscriptionStatus: sub.status,
      creditsRemaining: sub.creditsRemaining,
      creditsTotal: sub.creditsTotal,
      createdAt: u.created_at,
    };
  });

  const activePaidSubscriptions = users.filter(
    (u) => u.planSlug !== 'free' && u.subscriptionStatus === 'active',
  ).length;

  const rev = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'verified' AND currency = 'INR' THEN amount_inr ELSE 0 END), 0) as rev_inr,
         COALESCE(SUM(CASE WHEN status = 'verified' AND currency = 'USD' THEN amount_usd ELSE 0 END), 0) as rev_usd
       FROM payments`,
    )
    .get() as { rev_inr: number; rev_usd: number };

  const projectCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM projects`).get() as { cnt: number }
  ).cnt;
  const appCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM generated_apps`).get() as { cnt: number }
  ).cnt;
  const depCount = (
    db.prepare(`SELECT COUNT(*) as cnt FROM deployment_records`).get() as { cnt: number }
  ).cnt;
  const usageAgg = db
    .prepare(
      `SELECT COALESCE(SUM(credits_cost), 0) as credits, COALESCE(SUM(tokens_used), 0) as tokens FROM usage_records`,
    )
    .get() as { credits: number; tokens: number };

  const recentPaymentRows = db
    .prepare(
      `SELECT p.*, u.email as user_email
       FROM payments p
       LEFT JOIN users u ON p.user_id = u.id
       ORDER BY p.created_at DESC LIMIT 40`,
    )
    .all() as PaymentRow[];

  const recentDepRows = db
    .prepare(`SELECT * FROM deployment_records ORDER BY created_at DESC LIMIT 25`)
    .all() as DeploymentRow[];

  return {
    totalUsers: users.length,
    activePaidSubscriptions,
    totalRevenueInr: rev.rev_inr,
    totalRevenueUsd: rev.rev_usd,
    totalProjects: projectCount,
    totalVibeApps: appCount,
    totalDeployments: depCount,
    totalCreditsConsumed: usageAgg.credits,
    totalTokensUsed: usageAgg.tokens,
    users,
    recentPayments: recentPaymentRows.map(mapPayment),
    recentDeployments: recentDepRows.map(mapDeployment),
    plans: listSubscriptionPlans(true),
  };
}
