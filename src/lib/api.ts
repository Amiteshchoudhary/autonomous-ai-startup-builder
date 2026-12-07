import type {
  AdminOverviewMetrics,
  AgentExecutionLog,
  AgentKey,
  AuthUser,
  BillingCycle,
  BusinessBrandingConfig,
  CustomerLaunchWorkspace,
  DeploymentRecord,
  GeneratedApp,
  IntegrationStatus,
  InvoiceRecord,
  LaunchChecklistItem,
  PaymentProvider,
  PaymentTransaction,
  StartupProjectDetail,
  StartupProjectSummary,
  SubscriptionPlan,
  SubscriptionStatus,
  UsageSummary,
  UserRole,
  UserSubscription,
  VibeTestReport,
} from '../../shared/types';

// In-memory session token ONLY (never persisted in localStorage/sessionStorage for XSS defense)
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  upgradeRequired?: boolean;
  recommendedPlan?: string;

  constructor(
    message: string,
    status: number,
    meta?: { code?: string; upgradeRequired?: boolean; recommendedPlan?: string },
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = meta?.code;
    this.upgradeRequired = meta?.upgradeRequired;
    this.recommendedPlan = meta?.recommendedPlan;
  }
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (memoryAuthToken) {
    headers.Authorization = `Bearer ${memoryAuthToken}`;
  }
  return headers;
}

export interface LiveProjectRunState {
  projectId: string;
  isRunning: boolean;
  isRevising: boolean;
  runningAgents: AgentKey[];
  queuedAgents: AgentKey[];
  completedSoFar: number;
  totalSteps: number;
  bannerText: string;
  errorAgents: Partial<Record<AgentKey, string>>;
  discoveries: Partial<Record<AgentKey, string>>;
  agentStartedAt: Partial<Record<AgentKey, number>>;
  updatedAt: string;
}

export interface StreamPipelineEvent {
  type:
    | 'snapshot'
    | 'run_started'
    | 'version_created'
    | 'stage_start'
    | 'stage_complete'
    | 'stage_error'
    | 'pipeline_complete'
    | 'run_cancelled'
    | 'project_updated'
    | 'fatal_error';
  agentKey?: AgentKey;
  agentName?: string;
  parallelGroup?: string;
  completedSoFar?: number;
  totalSteps?: number;
  durationMs?: number;
  discoverySummary?: string;
  output?: unknown;
  log?: AgentExecutionLog;
  error?: string;
  versionNumber?: number;
  summaryNote?: string;
  completedAgents?: AgentKey[];
  failedAgents?: AgentKey[];
  project?: StartupProjectDetail;
  runState?: LiveProjectRunState;
  timestamp?: string;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    code?: string;
    upgradeRequired?: boolean;
    recommendedPlan?: string;
  };
  if (!res.ok) {
    throw new ApiError(
      data.error || `Request failed with status ${res.status}`,
      res.status,
      {
        code: data.code,
        upgradeRequired: data.upgradeRequired,
        recommendedPlan: data.recommendedPlan,
      },
    );
  }
  return data as T;
}

// ============================================================================
// HEALTH & AUTHENTICATION
// ============================================================================

export async function fetchHealthStatus(): Promise<IntegrationStatus> {
  const res = await fetch('/api/health');
  const data = await parseJsonResponse<{ ok: boolean; status: IntegrationStatus }>(res);
  return data.status;
}

export async function registerUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<{ user: AuthUser; token: string }>(res);
  setAuthToken(data.token);
  return data;
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<{ user: AuthUser; token: string }>(res);
  setAuthToken(data.token);
  return data;
}

export async function logoutUser(): Promise<void> {
  if (memoryAuthToken) {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: authHeaders(),
    }).catch(() => {});
  }
  setAuthToken(null);
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const res = await fetch('/api/auth/me', { headers: authHeaders() });
  const data = await parseJsonResponse<{ user: AuthUser }>(res);
  return data.user;
}

// ============================================================================
// SUBSCRIPTION PLANS, BILLING, CHECKOUT, INVOICES & USAGE
// ============================================================================

export async function fetchSubscriptionPlans(): Promise<{
  plans: SubscriptionPlan[];
  gateways: { razorpayLive: boolean; stripeLive: boolean };
}> {
  const res = await fetch('/api/plans');
  return parseJsonResponse(res);
}

export interface CheckoutOrderResponse {
  payment: PaymentTransaction;
  gatewayMode: 'live' | 'sandbox';
  providerKeyId: string | null;
  checkoutUrl: string | null;
  subscription: UserSubscription;
  sandboxVerification?: {
    testPaymentId: string;
    expectedSignature: string;
    note: string;
  };
}

export async function createBillingCheckout(input: {
  planId: string;
  billingCycle: BillingCycle;
  currency: 'INR' | 'USD';
  provider?: PaymentProvider;
  paymentMethod?: string;
}): Promise<CheckoutOrderResponse> {
  const res = await fetch('/api/billing/checkout', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  return parseJsonResponse<CheckoutOrderResponse>(res);
}

export async function verifyBillingPayment(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  paymentMethod?: string;
  simulateFailure?: boolean;
}): Promise<{
  payment: PaymentTransaction;
  invoice: InvoiceRecord;
  subscription: UserSubscription;
}> {
  const res = await fetch('/api/billing/verify', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  return parseJsonResponse(res);
}

export async function cancelBillingSubscription(): Promise<{
  subscription: UserSubscription;
  message: string;
}> {
  const res = await fetch('/api/billing/cancel', {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonResponse(res);
}

export async function fetchBillingTransactions(): Promise<PaymentTransaction[]> {
  const res = await fetch('/api/billing/transactions', { headers: authHeaders() });
  const data = await parseJsonResponse<{ transactions: PaymentTransaction[] }>(res);
  return data.transactions;
}

export async function fetchBillingInvoices(): Promise<InvoiceRecord[]> {
  const res = await fetch('/api/billing/invoices', { headers: authHeaders() });
  const data = await parseJsonResponse<{ invoices: InvoiceRecord[] }>(res);
  return data.invoices;
}

export async function fetchUsageSummary(): Promise<{
  usage: UsageSummary;
  subscription: UserSubscription;
}> {
  const res = await fetch('/api/usage', { headers: authHeaders() });
  return parseJsonResponse(res);
}

// ============================================================================
// STARTUP PROJECTS & 8-AGENT LANGGRAPH PIPELINE
// ============================================================================

export async function fetchProjects(): Promise<StartupProjectSummary[]> {
  const res = await fetch('/api/projects', { headers: authHeaders() });
  const data = await parseJsonResponse<{ projects: StartupProjectSummary[] }>(res);
  return data.projects;
}

export async function fetchProjectDetail(id: string): Promise<StartupProjectDetail> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
  });
  const data = await parseJsonResponse<{ project: StartupProjectDetail }>(res);
  return data.project;
}

export async function createStartupProject(input: {
  title?: string;
  rawIdea: string;
  targetIndustry: string;
  targetAudience: string;
  geographicMarket: string;
  businessModel: string;
  budgetTier: string;
  preferredTechStack: string;
}): Promise<StartupProjectDetail> {
  const res = await fetch('/api/projects', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  const data = await parseJsonResponse<{ project: StartupProjectDetail }>(res);
  return data.project;
}

export async function deleteStartupProject(id: string): Promise<void> {
  const res = await fetch(`/api/projects/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseJsonResponse<{ deleted: boolean }>(res);
}

export async function cancelProjectWorkflow(id: string): Promise<void> {
  await fetch(`/api/projects/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    headers: authHeaders(),
  }).catch(() => {});
}

export async function runSingleAgentStage(
  projectId: string,
  agentKey: AgentKey,
  revisionFeedback?: string,
  signal?: AbortSignal,
): Promise<StartupProjectDetail> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/agents/${encodeURIComponent(agentKey)}/run`,
    {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ revisionFeedback }),
      signal,
    },
  );
  const data = await parseJsonResponse<{ project: StartupProjectDetail }>(res);
  return data.project;
}

async function consumeSseStream(
  url: string,
  body: Record<string, unknown>,
  onEvent: (event: StreamPipelineEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as {
      error?: string;
      code?: string;
      upgradeRequired?: boolean;
      recommendedPlan?: string;
    };
    throw new ApiError(
      errBody.error || `Stream failed with status ${res.status}`,
      res.status,
      {
        code: errBody.code,
        upgradeRequired: errBody.upgradeRequired,
        recommendedPlan: errBody.recommendedPlan,
      },
    );
  }

  if (!res.body) {
    throw new Error('Server did not return a readable stream.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      const lines = part.split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const jsonStr = line.slice(6).trim();
          if (!jsonStr) continue;
          try {
            const parsed = JSON.parse(jsonStr) as StreamPipelineEvent;
            onEvent(parsed);
          } catch {
            // ignore keepalive comments
          }
        }
      }
    }
  }
}

export async function streamFullPipeline(
  projectId: string,
  options: { stages?: AgentKey[]; revisionFeedback?: string },
  onEvent: (event: StreamPipelineEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  await consumeSseStream(
    `/api/projects/${encodeURIComponent(projectId)}/run-pipeline`,
    options,
    onEvent,
    signal,
  );
}

export async function streamStartupRevision(
  projectId: string,
  options: { feedback: string; summaryNote?: string; targetStages?: AgentKey[] },
  onEvent: (event: StreamPipelineEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  await consumeSseStream(
    `/api/projects/${encodeURIComponent(projectId)}/revise`,
    options,
    onEvent,
    signal,
  );
}

const SSE_EVENT_NAMES: Array<StreamPipelineEvent['type']> = [
  'snapshot',
  'run_started',
  'version_created',
  'stage_start',
  'stage_complete',
  'stage_error',
  'pipeline_complete',
  'run_cancelled',
  'project_updated',
  'fatal_error',
];

export function subscribeToProjectEvents(
  projectId: string,
  onEvent: (event: StreamPipelineEvent) => void,
): () => void {
  const tokenQuery = memoryAuthToken ? `?token=${encodeURIComponent(memoryAuthToken)}` : '';
  const url = `/api/projects/${encodeURIComponent(projectId)}/events${tokenQuery}`;
  const source = new EventSource(url);

  const handleMessage = (raw: MessageEvent) => {
    try {
      const parsed = JSON.parse(raw.data) as StreamPipelineEvent;
      onEvent(parsed);
    } catch {
      // ignore non-JSON frames
    }
  };

  for (const eventName of SSE_EVENT_NAMES) {
    source.addEventListener(eventName, handleMessage as EventListener);
  }

  return () => {
    for (const eventName of SSE_EVENT_NAMES) {
      source.removeEventListener(eventName, handleMessage as EventListener);
    }
    source.close();
  };
}

// ============================================================================
// AI VIBE CODING STUDIO APIs
// ============================================================================

export async function fetchVibeApps(): Promise<GeneratedApp[]> {
  const res = await fetch('/api/vibe/apps', { headers: authHeaders() });
  const data = await parseJsonResponse<{ apps: GeneratedApp[] }>(res);
  return data.apps;
}

export async function generateVibeApp(input: {
  prompt: string;
  projectId?: string | null;
}): Promise<{ app: GeneratedApp; subscription: UserSubscription }> {
  const res = await fetch('/api/vibe/apps/generate', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  return parseJsonResponse(res);
}

export async function saveVibeAppFiles(
  appId: string,
  files: Array<{ path: string; language?: string; content: string }>,
  summary?: string,
): Promise<GeneratedApp> {
  const res = await fetch(`/api/vibe/apps/${encodeURIComponent(appId)}/files`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ files, summary }),
  });
  const data = await parseJsonResponse<{ app: GeneratedApp }>(res);
  return data.app;
}

export async function sendVibeChatEdit(
  appId: string,
  instruction: string,
  targetFilePath?: string,
): Promise<{ app: GeneratedApp; modifiedFiles: string[]; subscription: UserSubscription }> {
  const res = await fetch(`/api/vibe/apps/${encodeURIComponent(appId)}/chat`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ instruction, targetFilePath }),
  });
  return parseJsonResponse(res);
}

export async function restoreVibeAppVersion(
  appId: string,
  versionNumber: number,
): Promise<GeneratedApp> {
  const res = await fetch(
    `/api/vibe/apps/${encodeURIComponent(appId)}/restore/${versionNumber}`,
    {
      method: 'POST',
      headers: authHeaders(),
    },
  );
  const data = await parseJsonResponse<{ app: GeneratedApp }>(res);
  return data.app;
}

export async function runVibeAppTests(appId: string): Promise<{
  report: VibeTestReport;
  app: GeneratedApp;
  subscription: UserSubscription;
}> {
  const res = await fetch(`/api/vibe/apps/${encodeURIComponent(appId)}/test`, {
    method: 'POST',
    headers: authHeaders(),
  });
  return parseJsonResponse(res);
}

export async function deleteVibeApp(appId: string): Promise<void> {
  const res = await fetch(`/api/vibe/apps/${encodeURIComponent(appId)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parseJsonResponse(res);
}

export async function downloadVibeAppZip(appId: string, filename = 'startup-app.zip'): Promise<void> {
  const res = await fetch(`/api/vibe/apps/${encodeURIComponent(appId)}/download-zip`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    throw new Error('Failed to download production ZIP bundle.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ============================================================================
// BUSINESS LAUNCH CENTER & DEPLOYMENT APIs
// ============================================================================

export async function fetchLaunchWorkspace(projectId: string): Promise<CustomerLaunchWorkspace> {
  const res = await fetch(`/api/launch/${encodeURIComponent(projectId)}`, {
    headers: authHeaders(),
  });
  const data = await parseJsonResponse<{ workspace: CustomerLaunchWorkspace }>(res);
  return data.workspace;
}

export async function generateLaunchBranding(projectId: string): Promise<{
  workspace: CustomerLaunchWorkspace;
  subscription: UserSubscription;
}> {
  const res = await fetch(
    `/api/launch/${encodeURIComponent(projectId)}/branding/generate`,
    {
      method: 'POST',
      headers: authHeaders(),
    },
  );
  return parseJsonResponse(res);
}

export async function saveLaunchBranding(
  projectId: string,
  branding: BusinessBrandingConfig,
): Promise<CustomerLaunchWorkspace> {
  const res = await fetch(`/api/launch/${encodeURIComponent(projectId)}/branding`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ branding }),
  });
  const data = await parseJsonResponse<{ workspace: CustomerLaunchWorkspace }>(res);
  return data.workspace;
}

export async function saveLaunchChecklist(
  projectId: string,
  checklist: LaunchChecklistItem[],
): Promise<CustomerLaunchWorkspace> {
  const res = await fetch(`/api/launch/${encodeURIComponent(projectId)}/checklist`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ checklist }),
  });
  const data = await parseJsonResponse<{ workspace: CustomerLaunchWorkspace }>(res);
  return data.workspace;
}

export async function saveBusinessPaymentGateway(
  projectId: string,
  payload: {
    provider: 'razorpay' | 'stripe' | 'none';
    mode: 'sandbox' | 'live';
    merchantName: string;
    publicKey?: string;
    secretKey?: string;
    webhookConfigured: boolean;
  },
): Promise<CustomerLaunchWorkspace> {
  const res = await fetch(`/api/launch/${encodeURIComponent(projectId)}/business-gateway`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonResponse<{ workspace: CustomerLaunchWorkspace }>(res);
  return data.workspace;
}

export async function runBusinessGatewaySandboxTest(projectId: string): Promise<{
  verified: boolean;
  sandboxOrderId: string;
  message: string;
  workspace: CustomerLaunchWorkspace;
}> {
  const res = await fetch(
    `/api/launch/${encodeURIComponent(projectId)}/business-gateway/test-sandbox`,
    {
      method: 'POST',
      headers: authHeaders(),
    },
  );
  return parseJsonResponse(res);
}

export async function createAppDeployment(input: {
  appId: string;
  provider: DeploymentRecord['provider'];
  environment: 'preview' | 'production';
  customDomain?: string;
  envKeys?: string[];
  confirmedByUser: boolean;
}): Promise<{ deployment: DeploymentRecord; subscription: UserSubscription }> {
  const res = await fetch('/api/deployments', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(input),
  });
  return parseJsonResponse(res);
}

export async function rollbackAppDeployment(depId: string): Promise<DeploymentRecord> {
  const res = await fetch(`/api/deployments/${encodeURIComponent(depId)}/rollback`, {
    method: 'POST',
    headers: authHeaders(),
  });
  const data = await parseJsonResponse<{ deployment: DeploymentRecord }>(res);
  return data.deployment;
}

// ============================================================================
// ADMIN CONTROL PANEL APIs
// ============================================================================

export async function fetchAdminOverview(): Promise<AdminOverviewMetrics> {
  const res = await fetch('/api/admin/overview', { headers: authHeaders() });
  const data = await parseJsonResponse<{ overview: AdminOverviewMetrics }>(res);
  return data.overview;
}

export async function updateAdminPlan(
  planId: string,
  updates: Partial<SubscriptionPlan>,
): Promise<SubscriptionPlan> {
  const res = await fetch(`/api/admin/plans/${encodeURIComponent(planId)}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(updates),
  });
  const data = await parseJsonResponse<{ plan: SubscriptionPlan }>(res);
  return data.plan;
}

export async function updateAdminUser(
  userId: string,
  updates: {
    role?: UserRole;
    planId?: string;
    status?: SubscriptionStatus;
    creditsRemaining?: number;
  },
): Promise<AuthUser> {
  const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(updates),
  });
  const data = await parseJsonResponse<{ user: AuthUser }>(res);
  return data.user;
}

export async function refundAdminPayment(paymentId: string): Promise<PaymentTransaction> {
  const res = await fetch(`/api/admin/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'PATCH',
    headers: authHeaders(),
  });
  const data = await parseJsonResponse<{ payment: PaymentTransaction }>(res);
  return data.payment;
}
