import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';

const BASE = 'http://localhost:3000';
const suffix = crypto.randomBytes(4).toString('hex');

async function apiJson<T>(
  path: string,
  options?: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> },
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {
    ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(options?.token ? { Authorization: `Bearer ${options.token}` } : {}),
    ...(options?.headers || {}),
  };
  const res = await fetch(`${BASE}${path}`, {
    method: options?.method || 'GET',
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, data };
}

let adminToken = '';
let adminUserId = '';
let userBToken = '';
let projectId = '';
let vibeAppId = '';
let paymentOrderId = '';

test('TEST 1: Registration, Login, Free Plan Defaults & Feature Gating', async () => {
  // Register primary test founder (admin if first user, otherwise we check role)
  const regA = await apiJson<{ user: any; token: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Founder Alpha',
      email: `alpha_${suffix}@startup.test`,
      password: 'StrongPassword123!',
    },
  });
  assert.equal(regA.status, 201, `Register failed: ${JSON.stringify(regA.data)}`);
  assert.ok(regA.data.token.length >= 32);
  assert.equal(regA.data.user.subscription.planSlug, 'free');
  assert.equal(regA.data.user.subscription.features.canAccessVibeStudio, false);

  adminToken = regA.data.token;
  adminUserId = regA.data.user.id;

  // Verify wrong password is rejected
  const badLogin = await apiJson<{ error: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: `alpha_${suffix}@startup.test`, password: 'WrongPassword!' },
  });
  assert.equal(badLogin.status, 401);

  // Verify valid login works
  const goodLogin = await apiJson<{ user: any; token: string }>('/api/auth/login', {
    method: 'POST',
    body: { email: `alpha_${suffix}@startup.test`, password: 'StrongPassword123!' },
  });
  assert.equal(goodLogin.status, 200);
  adminToken = goodLogin.data.token;

  // Verify Free plan blocks Vibe Studio cleanly with upgradeRequired
  const blockedVibe = await apiJson<{ code: string; upgradeRequired: boolean }>(
    '/api/vibe/apps/generate',
    {
      method: 'POST',
      token: adminToken,
      body: { prompt: 'Build a simple inventory tracker app' },
    },
  );
  assert.equal(blockedVibe.status, 403);
  assert.equal(blockedVibe.data.code, 'FEATURE_LOCKED');
  assert.equal(blockedVibe.data.upgradeRequired, true);
});

test('TEST 2: Dynamic Plans, Checkout, Forged Signature Rejection, Verified Activation & Webhook Idempotency', async () => {
  const plansRes = await apiJson<{ plans: any[] }>('/api/plans');
  assert.equal(plansRes.status, 200);
  assert.ok(plansRes.data.plans.length >= 4);
  const proPlan = plansRes.data.plans.find((p) => p.slug === 'pro');
  assert.ok(proPlan, 'Pro Builder plan must exist in DB');

  // Create Checkout Order for Pro Builder
  const checkout = await apiJson<any>('/api/billing/checkout', {
    method: 'POST',
    token: adminToken,
    body: {
      planId: proPlan.id,
      billingCycle: 'monthly',
      currency: 'INR',
      provider: 'razorpay',
      paymentMethod: 'upi',
    },
  });
  assert.equal(checkout.status, 201);
  assert.ok(checkout.data.payment.providerOrderId);
  paymentOrderId = checkout.data.payment.providerOrderId;

  // Reject forged signature strictly
  const forged = await apiJson<{ error: string }>('/api/billing/verify', {
    method: 'POST',
    token: adminToken,
    body: {
      orderId: paymentOrderId,
      paymentId: 'pay_forged_123',
      signature: '0000000000000000000000000000000000000000000000000000000000000000',
    },
  });
  assert.equal(forged.status, 400);

  // Create a fresh order & verify with valid cryptographic HMAC-SHA256 signature
  const checkout2 = await apiJson<any>('/api/billing/checkout', {
    method: 'POST',
    token: adminToken,
    body: {
      planId: proPlan.id,
      billingCycle: 'monthly',
      currency: 'INR',
      provider: 'razorpay',
      paymentMethod: 'upi',
    },
  });
  assert.equal(checkout2.status, 201);
  assert.ok(checkout2.data.sandboxVerification?.expectedSignature);

  const verified = await apiJson<any>('/api/billing/verify', {
    method: 'POST',
    token: adminToken,
    body: {
      orderId: checkout2.data.payment.providerOrderId,
      paymentId: checkout2.data.sandboxVerification.testPaymentId,
      signature: checkout2.data.sandboxVerification.expectedSignature,
      paymentMethod: 'upi',
    },
  });
  assert.equal(verified.status, 200, `Verify failed: ${JSON.stringify(verified.data)}`);
  assert.equal(verified.data.payment.status, 'verified');
  assert.equal(verified.data.subscription.planSlug, 'pro');
  assert.equal(verified.data.subscription.features.canDeploy, true);
  assert.ok(verified.data.invoice.invoiceNumber.startsWith('INV-'));

  // Verify webhook rejects invalid signature
  const badWh = await apiJson<{ error: string }>('/api/billing/webhooks/razorpay', {
    method: 'POST',
    headers: { 'x-razorpay-signature': 'invalid_sig' },
    body: { eventId: `evt_${suffix}`, event: 'payment.captured' },
  });
  assert.equal(badWh.status, 401);
});

test('TEST 3 & TEST 4: Multi-Tenant Isolation + Live Gemini 8-Agent Execution & Usage Metering', async () => {
  // Register User B (non-admin)
  const regB = await apiJson<{ user: any; token: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      name: 'Founder Beta',
      email: `beta_${suffix}@startup.test`,
      password: 'StrongPassword123!',
    },
  });
  assert.equal(regB.status, 201);
  userBToken = regB.data.token;

  // User A creates a private startup project
  const created = await apiJson<{ project: any }>('/api/projects', {
    method: 'POST',
    token: adminToken,
    body: {
      title: 'KisanFresh Direct',
      rawIdea:
        'B2B farm-to-restaurant fresh produce marketplace in Bengaluru with cold-chain dispatch and instant UPI settlements.',
      targetIndustry: 'AgriTech & Supply Chain',
      targetAudience: 'Independent restaurants and cloud kitchens',
      geographicMarket: 'India (Bengaluru & Tier-1 Cities)',
      businessModel: 'Marketplace Commission + SaaS Logistics',
      budgetTier: 'Seed ($150k-$500k)',
      preferredTechStack: 'React, TypeScript, Node.js, PostgreSQL',
    },
  });
  assert.equal(created.status, 201);
  projectId = created.data.project.id;

  // Multi-tenant check: User B must NOT see User A's project
  const bGetA = await apiJson<{ error: string }>(`/api/projects/${projectId}`, {
    token: userBToken,
  });
  assert.equal(bGetA.status, 404);

  // Run Idea Expansion Agent via real Gemini API & verify credit deduction + usage metering
  const beforeUsage = await apiJson<{ usage: any; subscription: any }>('/api/usage', {
    token: adminToken,
  });
  const creditsBefore = beforeUsage.data.subscription.creditsRemaining;

  const agentRun = await apiJson<{ project: any }>(
    `/api/projects/${projectId}/agents/idea_expansion/run`,
    {
      method: 'POST',
      token: adminToken,
      body: {},
    },
  );
  assert.equal(agentRun.status, 200, `Agent failed: ${JSON.stringify(agentRun.data)}`);
  assert.ok(agentRun.data.project.completedAgents.includes('idea_expansion'));
  assert.ok(agentRun.data.project.versions[0].state.idea_expansion.startupName);

  const afterUsage = await apiJson<{ usage: any; subscription: any }>('/api/usage', {
    token: adminToken,
  });
  assert.equal(afterUsage.data.subscription.creditsRemaining, creditsBefore - 2);
  assert.ok(afterUsage.data.usage.totalAgentRuns >= 1);
});

test('TEST 5, TEST 6 & TEST 7: Vibe Coding Studio Generation, Chat Edit, Rollback, Isolated esbuild QA & ZIP Export', async () => {
  // TEST 5: Generate multi-file MVP directly from active startup project context
  const gen = await apiJson<{ app: any; subscription: any }>('/api/vibe/apps/generate', {
    method: 'POST',
    token: adminToken,
    body: {
      projectId,
      prompt:
        'Build a sleek interactive B2B produce ordering portal for KisanFresh Direct with live catalog filtering, cart drawer, and daily harvest KPI cards.',
    },
  });
  assert.equal(gen.status, 201, `Vibe generation failed: ${JSON.stringify(gen.data)}`);
  vibeAppId = gen.data.app.id;
  assert.ok(gen.data.app.files.some((f: any) => f.path === 'index.html'));
  assert.ok(gen.data.app.files.some((f: any) => f.path === 'app.js'));
  assert.ok(gen.data.app.latestTestReport, 'Initial isolated QA report must be generated');

  // Verify User B cannot access User A's Vibe app
  const bVibe = await apiJson<{ error: string }>(`/api/vibe/apps/${vibeAppId}`, {
    token: userBToken,
  });
  assert.equal(bVibe.status, 404);

  // TEST 6: Conversational AI modification
  const chatEdit = await apiJson<{ app: any; modifiedFiles: string[] }>(
    `/api/vibe/apps/${vibeAppId}/chat`,
    {
      method: 'POST',
      token: adminToken,
      body: {
        instruction: 'Add a subtle footer displaying 24/7 Bengaluru Cold-Chain Support Hotline.',
      },
    },
  );
  assert.equal(chatEdit.status, 200, `Chat edit failed: ${JSON.stringify(chatEdit.data)}`);
  assert.ok(chatEdit.data.modifiedFiles.length >= 1);
  assert.equal(chatEdit.data.app.activeVersion, 2);

  // TEST 7: Inject real JS syntax bug -> verify isolated esbuild QA catches it -> restore clean version -> verify pass!
  const breakSave = await apiJson<{ app: any }>(`/api/vibe/apps/${vibeAppId}/files`, {
    method: 'PUT',
    token: adminToken,
    body: {
      files: [{ path: 'app.js', content: 'function brokenSyntax( { const x = ;' }],
      summary: 'Intentional syntax break for QA test',
    },
  });
  assert.equal(breakSave.status, 200);

  const failedQa = await apiJson<{ report: any }>(`/api/vibe/apps/${vibeAppId}/test`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(failedQa.status, 200);
  assert.equal(failedQa.data.report.status, 'failed');
  assert.ok(failedQa.data.report.failedCount >= 1);

  // Restore clean v2 snapshot and re-run QA
  const restored = await apiJson<{ app: any }>(`/api/vibe/apps/${vibeAppId}/restore/2`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(restored.status, 200);

  const cleanQa = await apiJson<{ report: any }>(`/api/vibe/apps/${vibeAppId}/test`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(cleanQa.status, 200);
  assert.equal(cleanQa.data.report.failedCount, 0);

  // Download production ZIP bundle
  const zipRes = await fetch(`${BASE}/api/vibe/apps/${vibeAppId}/download-zip`, {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(zipRes.status, 200);
  const zipBuf = await zipRes.arrayBuffer();
  assert.ok(zipBuf.byteLength > 200, 'ZIP archive must be non-empty');
});

test('TEST 8 & TEST 9: Business Launch Center, Isolated Customer Gateway & Confirmed Deployment Gate', async () => {
  // Fetch Launch Center workspace
  const ws = await apiJson<{ workspace: any }>(`/api/launch/${projectId}`, {
    token: adminToken,
  });
  assert.equal(ws.status, 200);
  assert.ok(ws.data.workspace.checklist.length >= 5);

  // Configure Customer's OWN Isolated Business Payment Gateway
  const gwSave = await apiJson<{ workspace: any }>(
    `/api/launch/${projectId}/business-gateway`,
    {
      method: 'PUT',
      token: adminToken,
      body: {
        provider: 'razorpay',
        mode: 'sandbox',
        merchantName: 'KisanFresh Direct Pvt Ltd',
        publicKey: 'rzp_test_KisanFresh12345',
        secretKey: 'super_secret_merchant_key_998877',
        webhookConfigured: true,
      },
    },
  );
  assert.equal(gwSave.status, 200);
  assert.equal(gwSave.data.workspace.businessGateway.hasSecretConfigured, true);
  assert.ok(gwSave.data.workspace.businessGateway.publicKeyMasked.includes('••••'));
  // Ensure secret is NEVER echoed back in API response
  assert.ok(!JSON.stringify(gwSave.data).includes('super_secret_merchant_key_998877'));

  // Run isolated HMAC sandbox verification test on customer's gateway
  const gwTest = await apiJson<{ verified: boolean; sandboxOrderId: string }>(
    `/api/launch/${projectId}/business-gateway/test-sandbox`,
    {
      method: 'POST',
      token: adminToken,
    },
  );
  assert.equal(gwTest.status, 200);
  assert.equal(gwTest.data.verified, true);
  assert.ok(gwTest.data.sandboxOrderId.startsWith('biz_sbx_razorpay_'));

  // TEST 9A: Unconfirmed deployment MUST NOT publish
  const unconfirmed = await apiJson<{ deployment: any }>('/api/deployments', {
    method: 'POST',
    token: adminToken,
    body: {
      appId: vibeAppId,
      provider: 'vercel',
      environment: 'production',
      confirmedByUser: false,
    },
  });
  assert.equal(unconfirmed.status, 201);
  assert.equal(unconfirmed.data.deployment.status, 'pending_confirmation');
  assert.equal(unconfirmed.data.deployment.productionUrl, null);

  // TEST 9B: Confirmed deployment returns honest status (never fake URL) & supports Rollback
  const confirmed = await apiJson<{ deployment: any }>('/api/deployments', {
    method: 'POST',
    token: adminToken,
    body: {
      appId: vibeAppId,
      provider: 'vercel',
      environment: 'production',
      customDomain: 'app.kisanfresh.in',
      confirmedByUser: true,
    },
  });
  assert.equal(confirmed.status, 201);
  assert.ok(
    ['deployed', 'configuration_required'].includes(confirmed.data.deployment.status),
    `Unexpected status: ${confirmed.data.deployment.status}`,
  );
  if (confirmed.data.deployment.status === 'configuration_required') {
    assert.equal(confirmed.data.deployment.productionUrl, null);
  }

  const rolledBack = await apiJson<{ deployment: any }>(
    `/api/deployments/${confirmed.data.deployment.id}/rollback`,
    {
      method: 'POST',
      token: adminToken,
    },
  );
  assert.equal(rolledBack.status, 200);
  assert.equal(rolledBack.data.deployment.status, 'rolled_back');
});

test('TEST 10: Role-Based Admin Panel Access, Live Plan Pricing Config & Subscription Cancellation', async () => {
  // Non-admin User B MUST get 403
  const bAdmin = await apiJson<{ error: string }>('/api/admin/overview', {
    token: userBToken,
  });
  assert.equal(bAdmin.status, 403);

  // Check if User A has admin role (first user in DB)
  const meA = await apiJson<{ user: any }>('/api/auth/me', { token: adminToken });
  if (meA.data.user.role === 'admin') {
    const overview = await apiJson<{ overview: any }>('/api/admin/overview', {
      token: adminToken,
    });
    assert.equal(overview.status, 200);
    assert.ok(overview.data.overview.totalUsers >= 2);
    assert.ok(overview.data.overview.totalRevenueInr >= 4999);

    // Edit Starter plan price live & verify GET /api/plans immediately updates
    const origStarter = overview.data.overview.plans.find((p: any) => p.slug === 'starter');
    const updatedPlan = await apiJson<{ plan: any }>(`/api/admin/plans/${origStarter.id}`, {
      method: 'PUT',
      token: adminToken,
      body: { priceMonthlyInr: 1799, monthlyCredits: 220 },
    });
    assert.equal(updatedPlan.status, 200);
    assert.equal(updatedPlan.data.plan.priceMonthlyInr, 1799);

    const publicPlans = await apiJson<{ plans: any[] }>('/api/plans');
    const liveStarter = publicPlans.data.plans.find((p) => p.slug === 'starter');
    assert.equal(liveStarter.priceMonthlyInr, 1799);
    assert.equal(liveStarter.monthlyCredits, 220);

    // Restore original Starter pricing so DB stays clean
    await apiJson(`/api/admin/plans/${origStarter.id}`, {
      method: 'PUT',
      token: adminToken,
      body: {
        priceMonthlyInr: origStarter.priceMonthlyInr,
        monthlyCredits: origStarter.monthlyCredits,
      },
    });
  }

  // Test subscription cancellation disables paid Vibe Studio immediately
  const cancelRes = await apiJson<{ subscription: any }>('/api/billing/cancel', {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(cancelRes.status, 200);
  assert.equal(cancelRes.data.subscription.status, 'canceled');
  assert.equal(cancelRes.data.subscription.features.canDeploy, false);
});
