import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AgentKey,
  BillingCycle,
  BusinessBrandingConfig,
  DeploymentRecord,
  IntegrationStatus,
  LaunchChecklistItem,
  PaymentProvider,
  PlanFeatureFlags,
} from './shared/types.ts';
import { AGENT_PIPELINE_ORDER } from './shared/types.ts';
import { runLangGraphWorkflow } from './server/agents/graph.ts';
import type { AgentProgressEvent } from './server/agents/graph.ts';
import {
  countUserProjects,
  createNewVersionFromCurrent,
  createProject,
  deleteProject,
  getProjectDetail,
  listProjects,
} from './server/db.ts';
import {
  adminUpdateUserAccount,
  applyVibeAppUpdate,
  countUserVibeApps,
  createGeneratedApp,
  deductCreditsAndRecordUsage,
  deleteGeneratedApp,
  getAdminOverviewMetrics,
  getAuthUserById,
  getGeneratedApp,
  getOrCreateLaunchWorkspace,
  getPlanById,
  getUserIdBySessionHash,
  getUserSubscription,
  getUserUsageSummary,
  listSubscriptionPlans,
  listUserGeneratedApps,
  listUserInvoices,
  listUserPayments,
  markPaymentRefunded,
  recordUsageOnly,
  restoreVibeVersion,
  rollbackDeploymentRecord,
  saveVibeTestReport,
  updateCustomerBusinessGateway,
  updateLaunchBranding,
  updateLaunchChecklist,
  updateSubscriptionPlan,
} from './server/saasDb.ts';
import {
  attachAuthUser,
  checkFeatureAndCredits,
  hashSessionToken,
  loginAccount,
  logoutAccount,
  registerAccount,
  requireAdmin,
  requireAuth,
} from './server/services/auth.ts';
import type { AuthenticatedRequest } from './server/services/auth.ts';
import {
  buildAppZipBuffer,
  executeAppDeployment,
  generateBusinessBrandingForProject,
  isNetlifyConfigured,
  isVercelConfigured,
  maskGatewayPublicKey,
  testCustomerBusinessGatewaySandbox,
} from './server/services/deployment.ts';
import { projectEventBus } from './server/services/eventBus.ts';
import { getConfiguredGeminiModel, isGeminiConfigured } from './server/services/gemini.ts';
import {
  cancelUserSubscription,
  createCheckoutOrder,
  isRazorpayConfigured,
  isStripeConfigured,
  processPaymentWebhook,
  verifyAndActivatePayment,
} from './server/services/payments.ts';
import {
  editVibeAppFiles,
  generateVibeAppFiles,
  inferLanguage,
  runIsolatedAppTests,
} from './server/services/vibeCoder.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

app.disable('x-powered-by');
app.use(
  express.json({
    limit: '4mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  }),
);

// Security response headers (iframe-compatible: intentionally omits X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Clean JSON 400 response for malformed JSON payloads instead of HTML stack traces
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body.' });
      return;
    }
    next(err);
  },
);

// Sliding-window in-memory rate limiter for API routes
function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const cutoff = now - windowMs;
    const recent = (buckets.get(ip) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Too many requests. Please wait ${retryAfterSec}s before trying again.`,
      });
      return;
    }
    recent.push(now);
    buckets.set(ip, recent);
    if (buckets.size > 2000) {
      for (const [key, timestamps] of buckets) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          buckets.delete(key);
        }
      }
    }
    next();
  };
}

const generalApiLimiter = createRateLimiter(240, 60_000);
const aiExecutionLimiter = createRateLimiter(36, 60_000);
const authLimiter = createRateLimiter(40, 60_000);

app.use('/api', generalApiLimiter);
app.use('/api', attachAuthUser);

const VALID_AGENTS = new Set<string>(AGENT_PIPELINE_ORDER);
const SAFE_PROJECT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const activeProjectRuns = new Map<string, AbortController>();

function isValidAgentKey(key: string): key is AgentKey {
  return VALID_AGENTS.has(key);
}

function isValidProjectId(id: string): boolean {
  return SAFE_PROJECT_ID_RE.test(id);
}

// Reject invalid project IDs cleanly before querying SQLite
app.param('id', (_req, res, next, id: string) => {
  if (!isValidProjectId(id)) {
    res.status(400).json({ error: 'Invalid project identifier format.' });
    return;
  }
  next();
});

function broadcastAgentProgress(projectId: string, evt: AgentProgressEvent): void {
  if (evt.type === 'stage_start') {
    projectEventBus.markStageStart(projectId, evt);
  } else if (evt.type === 'stage_complete') {
    projectEventBus.markStageComplete(projectId, evt);
  } else if (evt.type === 'stage_error') {
    projectEventBus.markStageError(projectId, evt);
  } else if (evt.type === 'pipeline_complete') {
    projectEventBus.markPipelineComplete(projectId, evt);
  }
}

function getRequiredFeatureForAgent(
  agentKey: AgentKey,
): { feature?: keyof Omit<PlanFeatureFlags, 'highlights'>; label: string; plan: string } {
  switch (agentKey) {
    case 'competitor_analysis':
      return {
        feature: 'canRunCompetitorResearch',
        label: 'Competitor Analysis Agent',
        plan: 'Starter',
      };
    case 'feasibility_analysis':
      return {
        feature: 'canRunFeasibility',
        label: 'Business Feasibility Agent',
        plan: 'Starter',
      };
    case 'mvp_architecture':
    case 'mvp_prototyping':
      return {
        feature: 'canRunMvpArchitecture',
        label: 'MVP Architecture & Blueprint Agents',
        plan: 'Starter',
      };
    default:
      return { label: agentKey, plan: 'Free' };
  }
}

// ============================================================================
// HEALTH & SYSTEM STATUS
// ============================================================================

app.get('/api/health', (_req, res) => {
  const status: IntegrationStatus = {
    geminiConfigured: isGeminiConfigured(),
    geminiModel: getConfiguredGeminiModel(),
    googleSearchGrounding: isGeminiConfigured(),
    tavilyConfigured: Boolean(process.env.TAVILY_API_KEY?.trim()),
    sqliteConnected: true,
    razorpayConfigured: isRazorpayConfigured(),
    stripeConfigured: isStripeConfigured(),
    vercelConfigured: isVercelConfigured(),
    netlifyConfigured: isNetlifyConfigured(),
  };
  res.json({ ok: true, status });
});

// ============================================================================
// AUTHENTICATION & ACCOUNT ROUTES
// ============================================================================

app.post('/api/auth/register', authLimiter, (req, res) => {
  try {
    const { email, name, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof name !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Name, email, and password are required.' });
      return;
    }
    const { user, token } = registerAccount({ email, name, password });
    res.status(201).json({ user, token });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Registration failed.' });
  }
});

app.post('/api/auth/login', authLimiter, (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const { user, token } = loginAccount({ email, password });
    res.json({ user, token });
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Invalid credentials.' });
  }
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  logoutAccount(authReq.authTokenHash);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const fresh = getAuthUserById(authReq.authUser!.id);
  res.json({ user: fresh });
});

// ============================================================================
// CONFIGURABLE SUBSCRIPTION PLANS, BILLING, PAYMENTS, WEBHOOKS & USAGE
// ============================================================================

app.get('/api/plans', (_req, res) => {
  try {
    const plans = listSubscriptionPlans(false);
    res.json({
      plans,
      gateways: {
        razorpayLive: isRazorpayConfigured(),
        stripeLive: isStripeConfigured(),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load plans.' });
  }
});

app.get('/api/billing/subscription', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  res.json({ subscription: getUserSubscription(user.id) });
});

app.post('/api/billing/checkout', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).authUser!;
    const { planId, billingCycle, currency, provider, paymentMethod } = req.body ?? {};
    if (typeof planId !== 'string' || !planId.trim()) {
      res.status(400).json({ error: 'A valid planId is required.' });
      return;
    }
    const cycle: BillingCycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const curr: 'INR' | 'USD' = currency === 'USD' ? 'USD' : 'INR';
    const prov: PaymentProvider | undefined =
      provider === 'razorpay' || provider === 'stripe' || provider === 'sandbox'
        ? provider
        : undefined;

    const result = await createCheckoutOrder({
      user,
      planId,
      billingCycle: cycle,
      currency: curr,
      providerPreference: prov,
      paymentMethod: typeof paymentMethod === 'string' ? paymentMethod.slice(0, 40) : undefined,
    });

    res.status(201).json({
      ...result,
      subscription: getUserSubscription(user.id),
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Failed to create checkout order.',
    });
  }
});

app.post('/api/billing/verify', requireAuth, (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).authUser!;
    const { orderId, paymentId, signature, paymentMethod, simulateFailure } = req.body ?? {};
    if (typeof orderId !== 'string' || typeof paymentId !== 'string') {
      res.status(400).json({ error: 'orderId and paymentId are required.' });
      return;
    }
    const result = verifyAndActivatePayment({
      userId: user.id,
      orderId,
      paymentId,
      signature: typeof signature === 'string' ? signature : '',
      paymentMethod: typeof paymentMethod === 'string' ? paymentMethod : undefined,
      simulateFailure: Boolean(simulateFailure),
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Payment verification failed.',
    });
  }
});

app.post('/api/billing/cancel', requireAuth, (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).authUser!;
    const subscription = cancelUserSubscription(user.id);
    res.json({
      subscription,
      message:
        'Subscription canceled. Paid privileges are disabled immediately and no future charges will occur.',
    });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cancellation failed.' });
  }
});

app.get('/api/billing/transactions', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  res.json({ transactions: listUserPayments(user.id) });
});

app.get('/api/billing/invoices', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  res.json({ invoices: listUserInvoices(user.id) });
});

app.post('/api/billing/webhooks/:provider', (req, res) => {
  try {
    const providerParam = req.params.provider;
    if (providerParam !== 'razorpay' && providerParam !== 'stripe' && providerParam !== 'sandbox') {
      res.status(400).json({ error: 'Unsupported payment webhook provider.' });
      return;
    }
    const rawBody =
      (req as express.Request & { rawBody?: string }).rawBody || JSON.stringify(req.body ?? {});
    const signatureHeader = String(
      req.headers['x-razorpay-signature'] ||
        req.headers['stripe-signature'] ||
        req.headers['x-webhook-signature'] ||
        '',
    );
    const result = processPaymentWebhook({
      provider: providerParam,
      rawBody,
      signatureHeader,
      payload: (req.body ?? {}) as Record<string, unknown>,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(401).json({
      error: err instanceof Error ? err.message : 'Webhook signature verification failed.',
    });
  }
});

app.get('/api/usage', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  res.json({
    usage: getUserUsageSummary(user.id),
    subscription: getUserSubscription(user.id),
  });
});

// ============================================================================
// STARTUP PROJECTS & 8-AGENT LANGGRAPH PIPELINE (TENANT-ISOLATED + METERED)
// ============================================================================

app.get('/api/projects', (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).authUser;
    const projects = listProjects(authUser?.id ?? null);
    res.json({ projects });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to list projects.',
    });
  }
});

app.post('/api/projects', (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (authUser) {
      const currentCount = countUserProjects(authUser.id);
      if (currentCount >= authUser.subscription.maxProjects) {
        res.status(403).json({
          code: 'LIMIT_REACHED',
          upgradeRequired: true,
          recommendedPlan: authUser.subscription.planSlug === 'free' ? 'Starter' : 'Pro Builder',
          error: `You have reached your ${authUser.subscription.planName} limit of ${authUser.subscription.maxProjects} startup project(s). Upgrade your plan to create more projects.`,
        });
        return;
      }
    }

    const {
      title,
      rawIdea,
      targetIndustry,
      targetAudience,
      geographicMarket,
      businessModel,
      budgetTier,
      preferredTechStack,
    } = req.body ?? {};

    if (typeof rawIdea !== 'string' || rawIdea.trim().length < 10) {
      res.status(400).json({
        error: 'Please enter a startup idea with at least 10 characters.',
      });
      return;
    }
    if (rawIdea.length > 4000) {
      res.status(400).json({
        error: 'Startup idea must be 4,000 characters or fewer.',
      });
      return;
    }

    const project = createProject({
      userId: authUser?.id ?? null,
      title: typeof title === 'string' ? title.slice(0, 120) : undefined,
      rawIdea,
      targetIndustry: typeof targetIndustry === 'string' ? targetIndustry.slice(0, 80) : undefined,
      targetAudience: typeof targetAudience === 'string' ? targetAudience.slice(0, 140) : undefined,
      geographicMarket:
        typeof geographicMarket === 'string' ? geographicMarket.slice(0, 100) : undefined,
      businessModel: typeof businessModel === 'string' ? businessModel.slice(0, 100) : undefined,
      budgetTier: typeof budgetTier === 'string' ? budgetTier.slice(0, 80) : undefined,
      preferredTechStack:
        typeof preferredTechStack === 'string' ? preferredTechStack.slice(0, 160) : undefined,
    });
    res.status(201).json({ project });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to create project.',
    });
  }
});

app.get('/api/projects/:id', (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).authUser;
    const project = getProjectDetail(req.params.id, authUser?.id ?? null);
    if (!project) {
      res.status(404).json({ error: 'Startup project not found.' });
      return;
    }
    res.json({
      project,
      isRunning: activeProjectRuns.has(req.params.id),
      runState: projectEventBus.getState(req.params.id),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load project.',
    });
  }
});

/**
 * Persistent Server-Sent Events (SSE) stream pushing real-time status updates
 * for all 8 agents without polling.
 */
app.get('/api/projects/:id/events', (req, res) => {
  let requesterId: string | null = (req as AuthenticatedRequest).authUser?.id ?? null;
  if (!requesterId && typeof req.query.token === 'string' && req.query.token.length >= 16) {
    requesterId = getUserIdBySessionHash(hashSessionToken(req.query.token));
  }
  const project = getProjectDetail(req.params.id, requesterId);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }

  const unsubscribe = projectEventBus.subscribe(project.id, res, project);
  req.on('close', () => {
    unsubscribe();
  });
});

app.delete('/api/projects/:id', (req, res) => {
  try {
    const authUser = (req as AuthenticatedRequest).authUser;
    const project = getProjectDetail(req.params.id, authUser?.id ?? null);
    if (!project) {
      res.status(404).json({ error: 'Startup project not found.' });
      return;
    }
    const running = activeProjectRuns.get(req.params.id);
    if (running) {
      running.abort();
      activeProjectRuns.delete(req.params.id);
    }
    projectEventBus.clearProject(req.params.id);
    const deleted = deleteProject(req.params.id, authUser?.id ?? null);
    if (!deleted) {
      res.status(404).json({ error: 'Startup project not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to delete project.',
    });
  }
});

app.post('/api/projects/:id/cancel', (req, res) => {
  const authUser = (req as AuthenticatedRequest).authUser;
  const project = getProjectDetail(req.params.id, authUser?.id ?? null);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }
  const controller = activeProjectRuns.get(req.params.id);
  if (controller) {
    controller.abort();
    activeProjectRuns.delete(req.params.id);
    projectEventBus.markRunCancelled(req.params.id);
    res.json({ cancelled: true });
    return;
  }
  res.json({ cancelled: false });
});

app.post('/api/projects/:id/run-pipeline', aiExecutionLimiter, async (req, res) => {
  const authUser = (req as AuthenticatedRequest).authUser;
  const project = getProjectDetail(req.params.id, authUser?.id ?? null);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }

  if (activeProjectRuns.has(project.id)) {
    res.status(409).json({
      error:
        'An agent workflow is already running for this startup. Wait for completion or click Stop Workflow.',
    });
    return;
  }

  const bodyStages = Array.isArray(req.body?.stages) ? req.body.stages : AGENT_PIPELINE_ORDER;
  let stagesToRun: AgentKey[] = bodyStages.filter(
    (s: unknown): s is AgentKey => typeof s === 'string' && isValidAgentKey(s),
  );
  if (stagesToRun.length === 0) {
    res.status(400).json({ error: 'No valid agent stages requested.' });
    return;
  }

  // Enforce SaaS plan feature gates & credit balance for authenticated users
  if (authUser) {
    const freshUser = getAuthUserById(authUser.id)!;
    // If Free user clicks Run All Agents, check if they requested locked stages
    for (const stage of stagesToRun) {
      const reqFeat = getRequiredFeatureForAgent(stage);
      if (reqFeat.feature) {
        const check = checkFeatureAndCredits(freshUser, {
          requiredFeature: reqFeat.feature,
          featureLabel: reqFeat.label,
          recommendedPlan: reqFeat.plan,
        });
        if (!check.allowed) {
          res.status(check.status).json(check);
          return;
        }
      }
    }
    const creditCost = Math.max(2, stagesToRun.length * 2);
    const creditCheck = checkFeatureAndCredits(freshUser, { creditsNeeded: creditCost });
    if (!creditCheck.allowed) {
      res.status(creditCheck.status).json(creditCheck);
      return;
    }
    deductCreditsAndRecordUsage({
      userId: freshUser.id,
      projectId: project.id,
      actionType: 'pipeline_run',
      creditsCost: creditCost,
      tokensUsed: stagesToRun.length * 2400,
      metadata: { stages: stagesToRun },
    });
  }

  const revisionFeedback =
    typeof req.body?.revisionFeedback === 'string'
      ? req.body.revisionFeedback.slice(0, 2000)
      : undefined;

  const controller = new AbortController();
  activeProjectRuns.set(project.id, controller);
  projectEventBus.beginRun(project.id, stagesToRun, {
    bannerText: `Launching parallel LangGraph pipeline (${stagesToRun.length} agents)...`,
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const sendEvent = (payload: unknown) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 15_000);

  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const activeVersion =
      project.versions.find((v) => v.versionNumber === project.currentVersion) ||
      project.versions[0];

    await runLangGraphWorkflow({
      projectId: project.id,
      versionNumber: project.currentVersion,
      startupTitle: project.title,
      rawIdea: project.rawIdea,
      targetIndustry: project.targetIndustry,
      targetAudience: project.targetAudience,
      geographicMarket: project.geographicMarket,
      businessModel: project.businessModel,
      budgetTier: project.budgetTier,
      preferredTechStack: project.preferredTechStack,
      initialSnapshot: activeVersion?.state || {},
      stagesToRun,
      revisionFeedback,
      signal: controller.signal,
      onEvent: (evt) => {
        broadcastAgentProgress(project.id, evt);
        sendEvent(evt);
      },
    });

    const refreshed = getProjectDetail(project.id, authUser?.id ?? null);
    if (refreshed) {
      projectEventBus.markProjectUpdated(project.id, refreshed);
    }
    sendEvent({ type: 'project_updated', project: refreshed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Workflow execution failed.';
    if (msg.includes('cancelled') || controller.signal.aborted) {
      projectEventBus.markRunCancelled(project.id);
    } else {
      projectEventBus.markFatalError(project.id, msg);
    }
    sendEvent({
      type: 'fatal_error',
      error: msg,
    });
  } finally {
    clearInterval(heartbeat);
    activeProjectRuns.delete(project.id);
    projectEventBus.markRunFinished(project.id);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/projects/:id/agents/:agentKey/run', aiExecutionLimiter, async (req, res) => {
  const { id, agentKey } = req.params;
  if (!isValidAgentKey(agentKey)) {
    res.status(400).json({ error: `Invalid agent key: ${agentKey}` });
    return;
  }

  const authUser = (req as AuthenticatedRequest).authUser;
  const project = getProjectDetail(id, authUser?.id ?? null);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }

  if (activeProjectRuns.has(project.id)) {
    res.status(409).json({
      error:
        'Another agent is already executing on this project. Please wait or click Stop Workflow.',
    });
    return;
  }

  if (authUser) {
    const freshUser = getAuthUserById(authUser.id)!;
    const reqFeat = getRequiredFeatureForAgent(agentKey);
    const check = checkFeatureAndCredits(freshUser, {
      requiredFeature: reqFeat.feature,
      creditsNeeded: 2,
      featureLabel: reqFeat.label,
      recommendedPlan: reqFeat.plan,
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }
    deductCreditsAndRecordUsage({
      userId: freshUser.id,
      projectId: project.id,
      actionType:
        agentKey === 'market_research' || agentKey === 'competitor_analysis'
          ? 'market_search'
          : 'agent_run',
      creditsCost: 2,
      tokensUsed: 2400,
      metadata: { agentKey },
    });
  }

  const revisionFeedback =
    typeof req.body?.revisionFeedback === 'string'
      ? req.body.revisionFeedback.slice(0, 2000)
      : undefined;

  const controller = new AbortController();
  activeProjectRuns.set(project.id, controller);
  projectEventBus.beginRun(project.id, [agentKey]);

  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const activeVersion =
      project.versions.find((v) => v.versionNumber === project.currentVersion) ||
      project.versions[0];

    await runLangGraphWorkflow({
      projectId: project.id,
      versionNumber: project.currentVersion,
      startupTitle: project.title,
      rawIdea: project.rawIdea,
      targetIndustry: project.targetIndustry,
      targetAudience: project.targetAudience,
      geographicMarket: project.geographicMarket,
      businessModel: project.businessModel,
      budgetTier: project.budgetTier,
      preferredTechStack: project.preferredTechStack,
      initialSnapshot: activeVersion?.state || {},
      stagesToRun: [agentKey],
      revisionFeedback,
      signal: controller.signal,
      onEvent: (evt) => broadcastAgentProgress(project.id, evt),
    });

    const refreshed = getProjectDetail(project.id, authUser?.id ?? null);
    if (refreshed) {
      projectEventBus.markProjectUpdated(project.id, refreshed);
    }
    res.json({ project: refreshed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Agent execution failed.';
    if (msg.includes('cancelled') || controller.signal.aborted) {
      projectEventBus.markRunCancelled(project.id);
    }
    res.status(msg.includes('cancelled') ? 499 : 500).json({ error: msg });
  } finally {
    activeProjectRuns.delete(project.id);
    projectEventBus.markRunFinished(project.id);
  }
});

app.post('/api/projects/:id/revise', aiExecutionLimiter, async (req, res) => {
  const authUser = (req as AuthenticatedRequest).authUser;
  const project = getProjectDetail(req.params.id, authUser?.id ?? null);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }

  if (activeProjectRuns.has(project.id)) {
    res.status(409).json({
      error: 'A workflow is already running on this project. Stop or wait before starting a revision.',
    });
    return;
  }

  const feedback = typeof req.body?.feedback === 'string' ? req.body.feedback.trim() : '';
  if (feedback.length < 5) {
    res
      .status(400)
      .json({ error: 'Please provide specific revision feedback (at least 5 characters).' });
    return;
  }

  const requestedStages = Array.isArray(req.body?.targetStages)
    ? req.body.targetStages.filter(
        (s: unknown): s is AgentKey => typeof s === 'string' && isValidAgentKey(s),
      )
    : [];

  const stagesToRun: AgentKey[] =
    requestedStages.length > 0
      ? Array.from(new Set<AgentKey>([...requestedStages, 'pitch_deck', 'investor_feedback']))
      : ['idea_expansion', 'feasibility_analysis', 'pitch_deck', 'investor_feedback'];

  if (authUser) {
    const freshUser = getAuthUserById(authUser.id)!;
    const creditCost = stagesToRun.length * 2;
    const check = checkFeatureAndCredits(freshUser, { creditsNeeded: creditCost });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }
    deductCreditsAndRecordUsage({
      userId: freshUser.id,
      projectId: project.id,
      actionType: 'revision_run',
      creditsCost: creditCost,
      tokensUsed: stagesToRun.length * 2200,
      metadata: { stages: stagesToRun },
    });
  }

  const summaryNote =
    typeof req.body?.summaryNote === 'string' && req.body.summaryNote.trim()
      ? req.body.summaryNote.trim().slice(0, 140)
      : 'Revision incorporating investor & founder feedback';

  const controller = new AbortController();
  activeProjectRuns.set(project.id, controller);
  projectEventBus.beginRun(project.id, stagesToRun, {
    isRevising: true,
    bannerText: 'Forking new startup version and running refinement agents...',
  });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  const sendEvent = (payload: unknown) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    }
  };

  const heartbeat = setInterval(() => {
    if (!res.writableEnded) {
      res.write(': keepalive\n\n');
    }
  }, 15_000);

  res.on('close', () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  });

  try {
    const newVersion = createNewVersionFromCurrent(project.id, summaryNote, feedback);
    projectEventBus.markVersionCreated(project.id, newVersion.versionNumber, newVersion.summaryNote);
    sendEvent({
      type: 'version_created',
      versionNumber: newVersion.versionNumber,
      summaryNote: newVersion.summaryNote,
    });

    await runLangGraphWorkflow({
      projectId: project.id,
      versionNumber: newVersion.versionNumber,
      startupTitle: project.title,
      rawIdea: project.rawIdea,
      targetIndustry: project.targetIndustry,
      targetAudience: project.targetAudience,
      geographicMarket: project.geographicMarket,
      businessModel: project.businessModel,
      budgetTier: project.budgetTier,
      preferredTechStack: project.preferredTechStack,
      initialSnapshot: newVersion.state,
      stagesToRun,
      revisionFeedback: feedback,
      signal: controller.signal,
      onEvent: (evt) => {
        broadcastAgentProgress(project.id, evt);
        sendEvent(evt);
      },
    });

    const refreshed = getProjectDetail(project.id, authUser?.id ?? null);
    if (refreshed) {
      projectEventBus.markProjectUpdated(project.id, refreshed);
    }
    sendEvent({ type: 'project_updated', project: refreshed });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Revision workflow failed.';
    if (msg.includes('cancelled') || controller.signal.aborted) {
      projectEventBus.markRunCancelled(project.id);
    } else {
      projectEventBus.markFatalError(project.id, msg);
    }
    sendEvent({
      type: 'fatal_error',
      error: msg,
    });
  } finally {
    clearInterval(heartbeat);
    activeProjectRuns.delete(project.id);
    projectEventBus.markRunFinished(project.id);
    if (!res.writableEnded) {
      res.end();
    }
  }
});

// ============================================================================
// AI VIBE CODING STUDIO ROUTES (MODULES 4, 5, 6, 7, 9)
// ============================================================================

app.get('/api/vibe/apps', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  res.json({ apps: listUserGeneratedApps(user.id) });
});

app.post('/api/vibe/apps/generate', requireAuth, aiExecutionLimiter, async (req, res) => {
  try {
    const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
    const check = checkFeatureAndCredits(user, {
      requiredFeature: 'canAccessVibeStudio',
      creditsNeeded: 5,
      featureLabel: 'AI Vibe Coding Studio',
      recommendedPlan: 'Starter',
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }

    const appCount = countUserVibeApps(user.id);
    if (appCount >= user.subscription.maxVibeApps) {
      res.status(403).json({
        code: 'LIMIT_REACHED',
        upgradeRequired: true,
        recommendedPlan: 'Pro Builder',
        error: `You have reached your ${user.subscription.planName} limit of ${user.subscription.maxVibeApps} Vibe Studio application(s). Upgrade to build more apps.`,
      });
      return;
    }

    const { prompt, projectId } = req.body ?? {};
    let startupProject = null;
    if (typeof projectId === 'string' && projectId.trim()) {
      startupProject = getProjectDetail(projectId.trim(), user.id);
    }

    const cleanPrompt =
      typeof prompt === 'string' && prompt.trim().length >= 8
        ? prompt.trim().slice(0, 4000)
        : startupProject
          ? `Build a complete, responsive, interactive MVP web application for ${startupProject.title}: ${startupProject.rawIdea}`
          : '';

    if (!cleanPrompt) {
      res.status(400).json({
        error: 'Please enter an application prompt (at least 8 characters) or select a startup project.',
      });
      return;
    }

    const generated = await generateVibeAppFiles({
      prompt: cleanPrompt,
      startupProject,
    });

    deductCreditsAndRecordUsage({
      userId: user.id,
      projectId: startupProject?.id ?? null,
      actionType: 'vibe_generate',
      creditsCost: 5,
      tokensUsed: 6200,
      metadata: { appName: generated.appName, fileCount: generated.files.length },
    });

    const savedApp = createGeneratedApp({
      userId: user.id,
      projectId: startupProject?.id ?? null,
      name: generated.appName,
      description: generated.description,
      framework: generated.framework,
      prompt: cleanPrompt,
      files: generated.files,
      assistantSummary: generated.summary,
    });

    // Run isolated static verification immediately so user sees QA health right away
    const initialReport = await runIsolatedAppTests(savedApp.id, savedApp.files);
    saveVibeTestReport(initialReport, user.id);

    res.status(201).json({
      app: getGeneratedApp(savedApp.id, user.id),
      subscription: getUserSubscription(user.id),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate application.',
    });
  }
});

app.get('/api/vibe/apps/:appId', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  const found = getGeneratedApp(req.params.appId, user.id);
  if (!found) {
    res.status(404).json({ error: 'Vibe Studio application not found.' });
    return;
  }
  res.json({ app: found });
});

app.delete('/api/vibe/apps/:appId', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  const deleted = deleteGeneratedApp(req.params.appId, user.id);
  if (!deleted) {
    res.status(404).json({ error: 'Vibe Studio application not found.' });
    return;
  }
  res.json({ deleted: true });
});

app.put('/api/vibe/apps/:appId/files', requireAuth, (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).authUser!;
    const { files, summary } = req.body ?? {};
    if (!Array.isArray(files) || files.length === 0) {
      res.status(400).json({ error: 'At least one file is required.' });
      return;
    }
    const normalized = files
      .filter(
        (f: unknown): f is { path: string; content: string; language?: string } =>
          Boolean(f && typeof (f as { path?: unknown }).path === 'string' && typeof (f as { content?: unknown }).content === 'string'),
      )
      .map((f) => ({
        path: f.path,
        language: f.language || inferLanguage(f.path),
        content: f.content,
      }));

    if (normalized.length === 0) {
      res.status(400).json({ error: 'No valid file payloads provided.' });
      return;
    }

    const updated = applyVibeAppUpdate({
      appId: req.params.appId,
      userId: user.id,
      summary: typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 120) : 'Manual editor save',
      prompt: 'Manual code editor save',
      updatedFiles: normalized,
      recordChat: false,
    });
    res.json({ app: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save files.' });
  }
});

app.post('/api/vibe/apps/:appId/chat', requireAuth, aiExecutionLimiter, async (req, res) => {
  try {
    const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
    const check = checkFeatureAndCredits(user, {
      requiredFeature: 'canAccessVibeStudio',
      creditsNeeded: 3,
      featureLabel: 'Conversational AI Code Editor',
      recommendedPlan: 'Starter',
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }

    const existing = getGeneratedApp(req.params.appId, user.id);
    if (!existing) {
      res.status(404).json({ error: 'Vibe Studio application not found.' });
      return;
    }

    const { instruction, targetFilePath } = req.body ?? {};
    if (typeof instruction !== 'string' || instruction.trim().length < 4) {
      res.status(400).json({ error: 'Please describe the change you want AI to make.' });
      return;
    }

    const edited = await editVibeAppFiles({
      app: existing,
      instruction: instruction.trim().slice(0, 3000),
      targetFilePath: typeof targetFilePath === 'string' ? targetFilePath : undefined,
    });

    deductCreditsAndRecordUsage({
      userId: user.id,
      projectId: existing.projectId,
      actionType: 'vibe_chat',
      creditsCost: 3,
      tokensUsed: 4100,
      metadata: { appId: existing.id, modifiedFiles: edited.updatedFiles.map((f) => f.path) },
    });

    const updatedApp = applyVibeAppUpdate({
      appId: existing.id,
      userId: user.id,
      summary: edited.summary,
      prompt: instruction.trim().slice(0, 1200),
      updatedFiles: edited.updatedFiles,
      deletePaths: edited.deletePaths,
      assistantReply: edited.assistantReply,
      recordChat: true,
    });

    res.json({
      app: updatedApp,
      modifiedFiles: edited.updatedFiles.map((f) => f.path),
      subscription: getUserSubscription(user.id),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to apply conversational AI edit.',
    });
  }
});

app.post('/api/vibe/apps/:appId/restore/:versionNumber', requireAuth, (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).authUser!;
    const versionNum = Number(req.params.versionNumber);
    if (!Number.isInteger(versionNum) || versionNum < 1) {
      res.status(400).json({ error: 'Invalid version number.' });
      return;
    }
    const restored = restoreVibeVersion(req.params.appId, user.id, versionNum);
    res.json({ app: restored });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Restore failed.' });
  }
});

app.post('/api/vibe/apps/:appId/test', requireAuth, async (req, res) => {
  try {
    const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
    const check = checkFeatureAndCredits(user, {
      requiredFeature: 'canRunAutomatedTests',
      creditsNeeded: 1,
      featureLabel: 'Automated Application QA Runner',
      recommendedPlan: 'Starter',
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }

    const existing = getGeneratedApp(req.params.appId, user.id);
    if (!existing) {
      res.status(404).json({ error: 'Vibe Studio application not found.' });
      return;
    }

    const report = await runIsolatedAppTests(existing.id, existing.files);
    saveVibeTestReport(report, user.id);
    deductCreditsAndRecordUsage({
      userId: user.id,
      projectId: existing.projectId,
      actionType: 'vibe_test',
      creditsCost: 1,
      tokensUsed: 0,
      metadata: {
        appId: existing.id,
        status: report.status,
        passed: report.passedCount,
        failed: report.failedCount,
      },
    });

    res.json({
      report,
      app: getGeneratedApp(existing.id, user.id),
      subscription: getUserSubscription(user.id),
    });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Test run failed.' });
  }
});

app.get('/api/vibe/apps/:appId/download-zip', requireAuth, async (req, res) => {
  try {
    const user = (req as AuthenticatedRequest).authUser!;
    const existing = getGeneratedApp(req.params.appId, user.id);
    if (!existing) {
      res.status(404).json({ error: 'Vibe Studio application not found.' });
      return;
    }
    const zipBuf = await buildAppZipBuffer(existing);
    const safeName =
      existing.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'startup-app';
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}-v${existing.activeVersion}.zip"`);
    res.send(zipBuf);
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'ZIP export failed.' });
  }
});

// ============================================================================
// BUSINESS LAUNCH CENTER & DEPLOYMENT ROUTES (MODULES 8 & 10)
// ============================================================================

app.get('/api/launch/:projectId', requireAuth, (req, res) => {
  const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
  const check = checkFeatureAndCredits(user, {
    requiredFeature: 'canUseLaunchCenter',
    featureLabel: 'Business Launch Center',
    recommendedPlan: 'Starter',
  });
  if (!check.allowed) {
    res.status(check.status).json(check);
    return;
  }

  const project = getProjectDetail(req.params.projectId, user.id);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }

  const workspace = getOrCreateLaunchWorkspace(project.id, user.id, project.title);
  res.json({ workspace });
});

app.post('/api/launch/:projectId/branding/generate', requireAuth, aiExecutionLimiter, async (req, res) => {
  try {
    const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
    const check = checkFeatureAndCredits(user, {
      requiredFeature: 'canUseLaunchCenter',
      creditsNeeded: 2,
      featureLabel: 'AI Branding Studio',
      recommendedPlan: 'Starter',
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }

    const project = getProjectDetail(req.params.projectId, user.id);
    if (!project) {
      res.status(404).json({ error: 'Startup project not found.' });
      return;
    }

    const branding = await generateBusinessBrandingForProject(project);
    deductCreditsAndRecordUsage({
      userId: user.id,
      projectId: project.id,
      actionType: 'branding_generate',
      creditsCost: 2,
      tokensUsed: 1800,
      metadata: { businessName: branding.businessName },
    });

    const workspace = updateLaunchBranding(project.id, user.id, branding);
    res.json({ workspace, subscription: getUserSubscription(user.id) });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to generate business branding.',
    });
  }
});

app.put('/api/launch/:projectId/branding', requireAuth, (req, res) => {
  const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
  const check = checkFeatureAndCredits(user, {
    requiredFeature: 'canUseLaunchCenter',
    featureLabel: 'AI Branding Studio',
    recommendedPlan: 'Starter',
  });
  if (!check.allowed) {
    res.status(check.status).json(check);
    return;
  }
  const project = getProjectDetail(req.params.projectId, user.id);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }
  const branding = req.body?.branding as BusinessBrandingConfig | undefined;
  if (!branding || typeof branding.businessName !== 'string') {
    res.status(400).json({ error: 'Valid branding payload is required.' });
    return;
  }
  const workspace = updateLaunchBranding(project.id, user.id, branding);
  res.json({ workspace });
});

app.put('/api/launch/:projectId/checklist', requireAuth, (req, res) => {
  const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
  const check = checkFeatureAndCredits(user, {
    requiredFeature: 'canUseLaunchCenter',
    featureLabel: 'Launch Readiness Checklist',
    recommendedPlan: 'Starter',
  });
  if (!check.allowed) {
    res.status(check.status).json(check);
    return;
  }
  const project = getProjectDetail(req.params.projectId, user.id);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }
  const checklist = req.body?.checklist as LaunchChecklistItem[] | undefined;
  if (!Array.isArray(checklist)) {
    res.status(400).json({ error: 'checklist array is required.' });
    return;
  }
  const workspace = updateLaunchChecklist(project.id, user.id, checklist);
  res.json({ workspace });
});

app.put('/api/launch/:projectId/business-gateway', requireAuth, (req, res) => {
  const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
  const check = checkFeatureAndCredits(user, {
    requiredFeature: 'canUseLaunchCenter',
    featureLabel: 'Customer Business Payment Gateway',
    recommendedPlan: 'Starter',
  });
  if (!check.allowed) {
    res.status(check.status).json(check);
    return;
  }
  const project = getProjectDetail(req.params.projectId, user.id);
  if (!project) {
    res.status(404).json({ error: 'Startup project not found.' });
    return;
  }

  const current = getOrCreateLaunchWorkspace(project.id, user.id, project.title).businessGateway;
  const { provider, mode, merchantName, publicKey, secretKey, webhookConfigured } = req.body ?? {};
  const nextProvider =
    provider === 'razorpay' || provider === 'stripe' || provider === 'none'
      ? provider
      : current.provider;
  const nextMode = mode === 'live' ? 'live' : 'sandbox';
  const hasNewSecret = typeof secretKey === 'string' && secretKey.trim().length > 0;

  const workspace = updateCustomerBusinessGateway({
    projectId: project.id,
    userId: user.id,
    rawSecret: hasNewSecret ? secretKey : undefined,
    config: {
      provider: nextProvider,
      mode: nextMode,
      merchantName:
        typeof merchantName === 'string' ? merchantName.trim().slice(0, 100) : current.merchantName,
      publicKeyMasked:
        typeof publicKey === 'string' && publicKey.trim()
          ? maskGatewayPublicKey(publicKey)
          : current.publicKeyMasked,
      hasSecretConfigured: hasNewSecret ? true : current.hasSecretConfigured,
      webhookConfigured:
        typeof webhookConfigured === 'boolean' ? webhookConfigured : current.webhookConfigured,
      lastSandboxTestStatus: current.lastSandboxTestStatus,
      lastSandboxTestAt: current.lastSandboxTestAt,
      lastSandboxOrderId: current.lastSandboxOrderId,
    },
  });
  res.json({ workspace });
});

app.post('/api/launch/:projectId/business-gateway/test-sandbox', requireAuth, (req, res) => {
  try {
    const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
    const check = checkFeatureAndCredits(user, {
      requiredFeature: 'canUseLaunchCenter',
      featureLabel: 'Customer Business Payment Gateway',
      recommendedPlan: 'Starter',
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }
    const project = getProjectDetail(req.params.projectId, user.id);
    if (!project) {
      res.status(404).json({ error: 'Startup project not found.' });
      return;
    }

    const current = getOrCreateLaunchWorkspace(project.id, user.id, project.title).businessGateway;
    const result = testCustomerBusinessGatewaySandbox({
      projectId: project.id,
      userId: user.id,
      currentConfig: current,
    });
    res.json({
      ...result,
      workspace: getOrCreateLaunchWorkspace(project.id, user.id, project.title),
    });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Customer gateway sandbox test failed.',
    });
  }
});

app.post('/api/deployments', requireAuth, async (req, res) => {
  try {
    const user = getAuthUserById((req as AuthenticatedRequest).authUser!.id)!;
    const check = checkFeatureAndCredits(user, {
      requiredFeature: 'canDeploy',
      creditsNeeded: req.body?.confirmedByUser ? 2 : 0,
      featureLabel: 'One-Click Cloud Deployment',
      recommendedPlan: 'Pro Builder',
    });
    if (!check.allowed) {
      res.status(check.status).json(check);
      return;
    }

    const { appId, provider, environment, customDomain, envKeys, confirmedByUser } = req.body ?? {};
    if (typeof appId !== 'string' || !appId.trim()) {
      res.status(400).json({ error: 'Select a Vibe Studio application to deploy.' });
      return;
    }

    const targetApp = getGeneratedApp(appId.trim(), user.id);
    if (!targetApp) {
      res.status(404).json({ error: 'Vibe Studio application not found.' });
      return;
    }

    const allowedProviders: DeploymentRecord['provider'][] = [
      'vercel',
      'netlify',
      'render',
      'railway',
      'gcp_cloud_run',
    ];
    const cleanProvider: DeploymentRecord['provider'] = allowedProviders.includes(provider)
      ? provider
      : 'vercel';

    const deployment = await executeAppDeployment({
      app: targetApp,
      userId: user.id,
      provider: cleanProvider,
      environment: environment === 'preview' ? 'preview' : 'production',
      customDomain: typeof customDomain === 'string' ? customDomain.slice(0, 120) : undefined,
      envKeys: Array.isArray(envKeys)
        ? envKeys.filter((k): k is string => typeof k === 'string').slice(0, 20)
        : [],
      confirmedByUser: Boolean(confirmedByUser),
    });

    if (confirmedByUser) {
      deductCreditsAndRecordUsage({
        userId: user.id,
        projectId: targetApp.projectId,
        actionType: 'deployment',
        creditsCost: 2,
        tokensUsed: 0,
        metadata: { provider: cleanProvider, status: deployment.status },
      });
    } else {
      recordUsageOnly({
        userId: user.id,
        projectId: targetApp.projectId,
        actionType: 'deployment_prepared',
        metadata: { provider: cleanProvider },
      });
    }

    res.status(201).json({
      deployment,
      subscription: getUserSubscription(user.id),
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Deployment request failed.',
    });
  }
});

app.post('/api/deployments/:depId/rollback', requireAuth, (req, res) => {
  const user = (req as AuthenticatedRequest).authUser!;
  const updated = rollbackDeploymentRecord(req.params.depId, user.id);
  if (!updated) {
    res.status(404).json({ error: 'Deployment record not found.' });
    return;
  }
  res.json({ deployment: updated });
});

// ============================================================================
// ROLE-BASED ADMIN PANEL ROUTES (MODULE 12)
// ============================================================================

app.get('/api/admin/overview', requireAdmin, (_req, res) => {
  try {
    const overview = getAdminOverviewMetrics();
    res.json({ overview });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to load admin overview.',
    });
  }
});

app.put('/api/admin/plans/:planId', requireAdmin, (req, res) => {
  try {
    const existing = getPlanById(req.params.planId);
    if (!existing) {
      res.status(404).json({ error: 'Subscription plan not found.' });
      return;
    }
    const b = req.body ?? {};
    const updated = updateSubscriptionPlan(existing.id, {
      name: typeof b.name === 'string' ? b.name.trim().slice(0, 60) : undefined,
      tagline: typeof b.tagline === 'string' ? b.tagline.trim().slice(0, 140) : undefined,
      priceMonthlyInr:
        typeof b.priceMonthlyInr === 'number' && b.priceMonthlyInr >= 0
          ? Math.round(b.priceMonthlyInr)
          : undefined,
      priceYearlyInr:
        typeof b.priceYearlyInr === 'number' && b.priceYearlyInr >= 0
          ? Math.round(b.priceYearlyInr)
          : undefined,
      priceMonthlyUsd:
        typeof b.priceMonthlyUsd === 'number' && b.priceMonthlyUsd >= 0
          ? Math.round(b.priceMonthlyUsd)
          : undefined,
      priceYearlyUsd:
        typeof b.priceYearlyUsd === 'number' && b.priceYearlyUsd >= 0
          ? Math.round(b.priceYearlyUsd)
          : undefined,
      monthlyCredits:
        typeof b.monthlyCredits === 'number' && b.monthlyCredits >= 0
          ? Math.round(b.monthlyCredits)
          : undefined,
      maxProjects:
        typeof b.maxProjects === 'number' && b.maxProjects >= 1
          ? Math.round(b.maxProjects)
          : undefined,
      maxVibeApps:
        typeof b.maxVibeApps === 'number' && b.maxVibeApps >= 0
          ? Math.round(b.maxVibeApps)
          : undefined,
      features: b.features && typeof b.features === 'object' ? b.features : undefined,
      isActive: typeof b.isActive === 'boolean' ? b.isActive : undefined,
    });
    res.json({ plan: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Plan update failed.' });
  }
});

app.patch('/api/admin/users/:userId', requireAdmin, (req, res) => {
  try {
    const b = req.body ?? {};
    const updated = adminUpdateUserAccount(req.params.userId, {
      role: b.role === 'admin' || b.role === 'user' ? b.role : undefined,
      planId: typeof b.planId === 'string' ? b.planId : undefined,
      status:
        b.status === 'active' ||
        b.status === 'canceled' ||
        b.status === 'expired' ||
        b.status === 'past_due'
          ? b.status
          : undefined,
      creditsRemaining:
        typeof b.creditsRemaining === 'number' ? Math.max(0, Math.round(b.creditsRemaining)) : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: updated });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'User update failed.' });
  }
});

app.patch('/api/admin/payments/:paymentId/refund', requireAdmin, (req, res) => {
  const updated = markPaymentRefunded(req.params.paymentId);
  if (!updated) {
    res.status(404).json({ error: 'Payment transaction not found.' });
    return;
  }
  res.json({ payment: updated });
});

// ============================================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING
// ============================================================================

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Autonomous AI Startup Builder listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
