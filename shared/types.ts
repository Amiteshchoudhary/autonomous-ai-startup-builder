export type AgentKey =
  | 'idea_expansion'
  | 'market_research'
  | 'competitor_analysis'
  | 'feasibility_analysis'
  | 'mvp_architecture'
  | 'mvp_prototyping'
  | 'pitch_deck'
  | 'investor_feedback';

export type AgentRunStatus = 'pending' | 'running' | 'completed' | 'failed';

export const AGENT_PIPELINE_ORDER: AgentKey[] = [
  'idea_expansion',
  'market_research',
  'competitor_analysis',
  'feasibility_analysis',
  'mvp_architecture',
  'mvp_prototyping',
  'pitch_deck',
  'investor_feedback',
];

export type NavSection =
  | 'dashboard'
  | 'create'
  | 'vibe_studio'
  | 'launch_center'
  | 'idea_expansion'
  | 'market_research'
  | 'competitor_analysis'
  | 'feasibility_analysis'
  | 'mvp_architecture'
  | 'mvp_prototyping'
  | 'pitch_deck'
  | 'investor_feedback'
  | 'saved_projects'
  | 'billing'
  | 'admin';

export interface AgentMeta {
  key: AgentKey;
  index: number;
  name: string;
  shortName: string;
  navSection: NavSection;
  description: string;
  toolsUsed: string[];
  parallelGroup?: 'research';
}

export const AGENT_METADATA: Record<AgentKey, AgentMeta> = {
  idea_expansion: {
    key: 'idea_expansion',
    index: 1,
    name: 'Idea Expansion Agent',
    shortName: 'Idea Expansion',
    navSection: 'idea_expansion',
    description:
      'Refines your raw startup idea into problem framing, unique selling propositions, target customers, and commercial opportunities.',
    toolsUsed: ['Gemini Strategy Engine'],
  },
  market_research: {
    key: 'market_research',
    index: 2,
    name: 'Market Research Agent',
    shortName: 'Market Research',
    navSection: 'market_research',
    description:
      'Runs real-time Google-grounded market research to evaluate demand, sizing signals, industry trends, and cited sources.',
    toolsUsed: ['Google Search Grounding', 'Web Research'],
    parallelGroup: 'research',
  },
  competitor_analysis: {
    key: 'competitor_analysis',
    index: 3,
    name: 'Competitor Analysis Agent',
    shortName: 'Competitor Analysis',
    navSection: 'competitor_analysis',
    description:
      'Discovers real market competitors via live web search, compares pricing and positioning, and highlights differentiation gaps.',
    toolsUsed: ['Google Search Grounding', 'Competitive Intel'],
    parallelGroup: 'research',
  },
  feasibility_analysis: {
    key: 'feasibility_analysis',
    index: 4,
    name: 'Business Feasibility Agent',
    shortName: 'Business Feasibility',
    navSection: 'feasibility_analysis',
    description:
      'Models technical complexity, startup costs, revenue models, operational risks, and financial assumptions transparently.',
    toolsUsed: ['Gemini Financial & Tech Modeling'],
  },
  mvp_architecture: {
    key: 'mvp_architecture',
    index: 5,
    name: 'MVP Architecture Agent',
    shortName: 'MVP Architecture',
    navSection: 'mvp_architecture',
    description:
      'Designs end-to-end system topology, frontend/backend stack, database architecture, API requirements, and milestones.',
    toolsUsed: ['Gemini Systems Architect'],
  },
  mvp_prototyping: {
    key: 'mvp_prototyping',
    index: 6,
    name: 'MVP Blueprint Generator',
    shortName: 'MVP Blueprint',
    navSection: 'mvp_prototyping',
    description:
      'Produces a complete implementation blueprint covering user journeys, workflows, schemas, APIs, roadmap, testing, and deployment.',
    toolsUsed: ['Gemini Blueprint Architect'],
  },
  pitch_deck: {
    key: 'pitch_deck',
    index: 7,
    name: 'Pitch Deck Generator',
    shortName: 'Pitch Deck',
    navSection: 'pitch_deck',
    description:
      'Builds an investor-ready 12-slide presentation with speaker notes, preview studio, and PPTX/PDF export.',
    toolsUsed: ['Gemini Narrative Studio'],
  },
  investor_feedback: {
    key: 'investor_feedback',
    index: 8,
    name: 'Investor Feedback Agent',
    shortName: 'Investor Evaluation',
    navSection: 'investor_feedback',
    description:
      'Simulates venture partner due diligence, identifies risks, asks tough IC questions, and powers versioned concept refinement.',
    toolsUsed: ['Gemini VC Diligence'],
  },
};

export interface VerifiedSource {
  title: string;
  url: string;
  publicationDate?: string;
  retrievedAt: string;
  snippet?: string;
  provider: 'google_search' | 'tavily';
}

export interface IdeaExpansionOutput {
  startupName: string;
  tagline: string;
  executiveSummary: string;
  problemStatement: string;
  proposedSolution: string;
  valueProposition: string;
  uniqueSellingPropositions: string[];
  improvedStartupConcepts: Array<{
    conceptName: string;
    angle: string;
    description: string;
  }>;
  targetCustomers: Array<{
    segment: string;
    painPoints: string[];
    willingnessToPay: string;
    acquisitionChannel: string;
  }>;
  innovativeFeatures: Array<{
    name: string;
    description: string;
    priority: 'MVP Core' | 'Phase 2' | 'Differentiator';
  }>;
  businessOpportunities: Array<{
    title: string;
    model: string;
    description: string;
    estimatedTimeline: string;
  }>;
  searchKeywords: string[];
  generatedAt: string;
}

export interface MarketResearchOutput {
  overview: string;
  retrievedAt: string;
  searchAvailability: {
    webSearchActive: boolean;
    provider: string;
    limitationNotice?: string;
  };
  marketSizeAndGrowth: {
    summary: string;
    growthDrivers: string[];
    dataBasis: 'verified_web' | 'ai_estimate';
  };
  customerPainPoints: Array<{
    painPoint: string;
    severity: 'High' | 'Medium' | 'Emerging';
    evidence: string;
  }>;
  marketTrends: Array<{
    trend: string;
    evidence: string;
    impact: 'High' | 'Medium' | 'Emerging';
    dataBasis: 'verified_web' | 'ai_synthesis';
    sourceUrl?: string;
    sourceTitle?: string;
    publicationDate?: string;
  }>;
  targetSegments: Array<{
    segmentName: string;
    profile: string;
    demandSignal: string;
    estimatedSizeNote: string;
    dataBasis: 'verified_web' | 'ai_estimate';
  }>;
  customerDemandAnalysis: string;
  marketOpportunities: Array<{
    opportunity: string;
    whyNow: string;
    entryBarrier: 'Low' | 'Medium' | 'High';
  }>;
  verifiedSources: VerifiedSource[];
  generatedAt: string;
}

export interface CompetitorAnalysisOutput {
  landscapeSummary: string;
  retrievedAt: string;
  searchAvailability: {
    webSearchActive: boolean;
    provider: string;
    limitationNotice?: string;
  };
  competitors: Array<{
    name: string;
    website: string;
    category: 'Direct' | 'Indirect' | 'Adjacent';
    positioning: string;
    summary: string;
    keyFeatures: string[];
    pricingModel: string;
    pricingBasis: 'verified_web' | 'ai_estimate';
    strengths: string[];
    weaknesses: string[];
    sourceUrl?: string;
    publicationDate?: string;
  }>;
  comparisonMatrix: Array<{
    capability: string;
    ourStartup: string;
    competitorCoverage: Record<string, string>;
  }>;
  marketGaps: Array<{
    gap: string;
    evidence: string;
    opportunityLever: string;
  }>;
  differentiationStrategies: Array<{
    strategy: string;
    executionPlan: string;
    defensibility: string;
  }>;
  verifiedSources: VerifiedSource[];
  generatedAt: string;
}

export interface FeasibilityAnalysisOutput {
  methodologyDisclaimer: string;
  overallVerdict: 'Strong Proceed' | 'Proceed with Caution' | 'Requires Pivot';
  executiveAssessment: string;
  technical: {
    rating: 'High' | 'Moderate' | 'Complex';
    summary: string;
    requiredTechnologies: Array<{
      layer: string;
      technology: string;
      maturity: 'Proven' | 'Emerging' | 'Experimental';
    }>;
    developmentComplexity: string;
    mvpBuildTimeWeeks: number;
    infrastructureRequirements: string[];
    technicalRisks: Array<{
      risk: string;
      severity: 'High' | 'Medium' | 'Low';
      mitigation: string;
    }>;
  };
  financial: {
    rating: 'Viable' | 'Tight Margins' | 'Capital Intensive';
    summary: string;
    estimatedMvpCostUsd: number;
    monthlyOpExUsd: number;
    costBreakdown: Array<{
      category: string;
      monthlyEstimateUsd: number;
      basis: 'verified_benchmark' | 'ai_estimate';
      notes: string;
    }>;
    revenueModels: Array<{
      model: string;
      description: string;
      fitRationale: string;
    }>;
    pricingStrategies: Array<{
      tierName: string;
      monthlyPriceUsd: number;
      targetCustomer: string;
      includedValue: string;
    }>;
    breakEvenAssumptions: {
      estimatedBreakEvenMonth: number;
      targetPayingCustomers: number;
      estimatedArpuUsd: number;
      estimatedCacUsd: number;
      assumptionsNote: string;
    };
    monthlyProjections: Array<{
      month: string;
      revenueUsd: number;
      expensesUsd: number;
      netCashflowUsd: number;
      customers: number;
    }>;
  };
  business: {
    rating: 'Strong' | 'Moderate' | 'Challenging';
    summary: string;
    marketDemandEvidence: string;
    demandBasis: 'verified_web' | 'ai_estimate';
    operationalChallenges: string[];
    customerAcquisitionPlan: string[];
    scalabilityAssessment: string;
    businessRisks: Array<{
      risk: string;
      severity: 'High' | 'Medium' | 'Low';
      mitigation: string;
    }>;
  };
  verifiedVsEstimatedLedger: Array<{
    claim: string;
    classification: 'Verified Source' | 'AI Estimate';
    sourceOrAssumption: string;
  }>;
  generatedAt: string;
}

export interface MvpArchitectureOutput {
  architectureSummary: string;
  techStack: Array<{
    layer:
      | 'Frontend'
      | 'Backend'
      | 'Database'
      | 'AI / Orchestration'
      | 'Infrastructure'
      | 'Auth & Security';
    technology: string;
    rationale: string;
    alternativesConsidered: string;
  }>;
  diagramNodes: Array<{
    id: string;
    label: string;
    layer: 'Client' | 'API' | 'AI' | 'Data' | 'External';
    description: string;
  }>;
  diagramEdges: Array<{
    from: string;
    to: string;
    label: string;
  }>;
  mermaidDiagram: string;
  databaseSchema: Array<{
    tableName: string;
    purpose: string;
    columns: Array<{
      name: string;
      type: string;
      constraints: string;
    }>;
  }>;
  apiSpecifications: Array<{
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    summary: string;
    authRequired: boolean;
    requestExample: string;
    responseExample: string;
  }>;
  implementationMilestones: Array<{
    phase: string;
    durationWeeks: string;
    deliverables: string[];
    exitCriteria: string;
  }>;
  generatedAt: string;
}

export interface MvpBlueprintOutput {
  productOverview: {
    title: string;
    mission: string;
    coreHypothesis: string;
    targetLaunchScope: string;
  };
  coreFeatures: Array<{
    name: string;
    priority: 'P0 Must-Have' | 'P1 Launch' | 'P2 Fast-Follow';
    userValue: string;
    acceptanceCriteria: string;
  }>;
  userJourney: Array<{
    stage: string;
    userAction: string;
    systemResponse: string;
    successMetric: string;
  }>;
  applicationWorkflow: Array<{
    stepNumber: number;
    stepName: string;
    actor: string;
    dataFlow: string;
    outcome: string;
  }>;
  frontendArchitecture: {
    framework: string;
    stateManagement: string;
    stylingSystem: string;
    keyScreens: Array<{
      screenName: string;
      route: string;
      purpose: string;
    }>;
    performanceConsiderations: string[];
  };
  backendArchitecture: {
    runtimeAndFramework: string;
    servicePattern: string;
    authenticationStrategy: string;
    asyncAndBackgroundJobs: string;
    securityControls: string[];
  };
  databaseSchema: Array<{
    tableName: string;
    description: string;
    primaryKey: string;
    keyColumns: string[];
    relationships: string;
  }>;
  apiEndpoints: Array<{
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    path: string;
    purpose: string;
    auth: string;
    payloadSummary: string;
  }>;
  technologyRecommendations: Array<{
    category: string;
    recommendedTool: string;
    whyRecommended: string;
  }>;
  developmentRoadmap: Array<{
    sprintOrPhase: string;
    timeframe: string;
    focusArea: string;
    keyDeliverables: string[];
  }>;
  estimatedTimeline: {
    totalWeeks: number;
    recommendedTeam: string;
    assumptions: string;
    criticalPathRisks: string[];
  };
  testingStrategy: {
    unitTesting: string;
    integrationTesting: string;
    endToEndTesting: string;
    aiAndQualityValidation: string;
    securityAndLoadTesting: string;
  };
  deploymentStrategy: {
    hostingPlatform: string;
    ciCdPipeline: string;
    environments: string[];
    monitoringAndObservability: string;
    rollbackAndScalingPlan: string;
  };
  generatedAt: string;
}

export interface PitchSlide {
  slideNumber: number;
  title: string;
  subtitle: string;
  keyMessage: string;
  bullets: string[];
  metricHighlight?: {
    label: string;
    value: string;
    basis: 'Verified' | 'AI Estimate';
  };
  speakerNotes: string;
  visualLayout: 'hero' | 'split' | 'grid' | 'comparison' | 'metrics' | 'timeline';
}

export interface PitchDeckOutput {
  deckTitle: string;
  tagline: string;
  targetRaiseAmount: string;
  fundingStage: string;
  slides: PitchSlide[];
  generatedAt: string;
}

export interface InvestorFeedbackOutput {
  investorPersona: {
    name: string;
    title: string;
    fundFocus: string;
  };
  investmentVerdict: 'Strong Interest' | 'Follow Closely' | 'Pass for Now';
  readinessSummary: string;
  businessPotential: {
    strengths: string[];
    marketTimingAssessment: string;
    scalabilityView: string;
  };
  weaknessesAndRisks: Array<{
    area: string;
    severity: 'Critical' | 'Moderate' | 'Watch';
    critique: string;
    impactOnFundraising: string;
  }>;
  challengingQuestions: Array<{
    question: string;
    whyInvestorsAsk: string;
    suggestedAnswerDirection: string;
  }>;
  actionableImprovements: Array<{
    id: string;
    targetAgent: AgentKey;
    title: string;
    recommendation: string;
    expectedImpact: string;
  }>;
  generatedAt: string;
}

export interface StartupStateSnapshot {
  idea_expansion?: IdeaExpansionOutput;
  market_research?: MarketResearchOutput;
  competitor_analysis?: CompetitorAnalysisOutput;
  feasibility_analysis?: FeasibilityAnalysisOutput;
  mvp_architecture?: MvpArchitectureOutput;
  mvp_prototyping?: MvpBlueprintOutput;
  pitch_deck?: PitchDeckOutput;
  investor_feedback?: InvestorFeedbackOutput;
}

export interface ProjectVersion {
  id: number;
  projectId: string;
  versionNumber: number;
  summaryNote: string;
  feedbackApplied: string | null;
  state: StartupStateSnapshot;
  createdAt: string;
}

export interface AgentExecutionLog {
  id: number;
  projectId: string;
  versionNumber: number;
  agentKey: AgentKey;
  status: 'running' | 'completed' | 'error';
  message: string;
  durationMs: number | null;
  createdAt: string;
}

export interface StartupProjectSummary {
  id: string;
  title: string;
  rawIdea: string;
  targetIndustry: string;
  targetAudience: string;
  geographicMarket: string;
  businessModel: string;
  budgetTier: string;
  preferredTechStack: string;
  currentVersion: number;
  completedAgents: AgentKey[];
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface StartupProjectDetail extends StartupProjectSummary {
  versions: ProjectVersion[];
  logs: AgentExecutionLog[];
}

export interface IntegrationStatus {
  geminiConfigured: boolean;
  geminiModel: string;
  googleSearchGrounding: boolean;
  tavilyConfigured: boolean;
  sqliteConnected: boolean;
  razorpayConfigured?: boolean;
  stripeConfigured?: boolean;
  vercelConfigured?: boolean;
  netlifyConfigured?: boolean;
}

// ============================================================================
// SAAS SUBSCRIPTION, AUTH, BILLING, VIBE CODING STUDIO, LAUNCH & ADMIN TYPES
// ============================================================================

export type UserRole = 'user' | 'admin';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'expired' | 'pending';
export type PaymentProvider = 'razorpay' | 'stripe' | 'sandbox';

export interface PlanFeatureFlags {
  canRunCompetitorResearch: boolean;
  canRunFeasibility: boolean;
  canRunMvpArchitecture: boolean;
  canAccessVibeStudio: boolean;
  canRunAutomatedTests: boolean;
  canUseLaunchCenter: boolean;
  canDeploy: boolean;
  canTeamCollaborate: boolean;
  prioritySupport: boolean;
  highlights: string[];
}

export interface SubscriptionPlan {
  id: string;
  slug: 'free' | 'starter' | 'pro' | 'founder' | string;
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
  updatedAt: string;
}

export interface UserSubscription {
  id: string;
  userId: string;
  planId: string;
  planSlug: string;
  planName: string;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  provider: PaymentProvider;
  providerCustomerId: string | null;
  providerSubscriptionId: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  creditsRemaining: number;
  creditsTotal: number;
  maxProjects: number;
  maxVibeApps: number;
  features: PlanFeatureFlags;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt: string;
  subscription: UserSubscription;
}

export interface PaymentTransaction {
  id: string;
  userId: string;
  userEmail?: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  provider: PaymentProvider;
  providerOrderId: string;
  providerPaymentId: string | null;
  amountInr: number;
  amountUsd: number;
  currency: 'INR' | 'USD';
  paymentMethod: string;
  status: 'created' | 'verified' | 'failed' | 'refunded';
  signatureVerified: boolean;
  refundStatus: 'none' | 'requested' | 'processed';
  failureReason: string | null;
  createdAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  userId: string;
  paymentId: string;
  planName: string;
  billingCycle: BillingCycle;
  amountDisplay: string;
  currency: 'INR' | 'USD';
  status: 'paid' | 'refunded' | 'void';
  issuedAt: string;
}

export interface UsageRecord {
  id: number;
  userId: string;
  projectId: string | null;
  actionType: string;
  creditsCost: number;
  tokensUsed: number;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface UsageSummary {
  totalPrompts: number;
  totalAgentRuns: number;
  totalMarketSearches: number;
  totalVibeBuilds: number;
  totalTestRuns: number;
  totalDeployments: number;
  totalCreditsConsumed: number;
  totalTokensUsed: number;
  recentRecords: UsageRecord[];
}

export interface VibeProjectFile {
  path: string;
  language: string;
  content: string;
  updatedAt: string;
}

export interface VibeCodeVersion {
  id: number;
  appId: string;
  versionNumber: number;
  summary: string;
  prompt: string;
  files: VibeProjectFile[];
  createdAt: string;
}

export interface VibeChatMessage {
  id: number;
  appId: string;
  role: 'user' | 'assistant';
  content: string;
  modifiedFiles: string[];
  createdAt: string;
}

export interface VibeTestCase {
  id: string;
  category: 'Syntax' | 'HTML' | 'JSON' | 'Database' | 'Security' | 'Responsive';
  name: string;
  status: 'passed' | 'failed' | 'warning';
  details: string;
  file?: string;
  suggestedFix?: string;
}

export interface VibeTestReport {
  id: string;
  appId: string;
  status: 'passed' | 'failed';
  passedCount: number;
  failedCount: number;
  warningCount: number;
  durationMs: number;
  cases: VibeTestCase[];
  summary: string;
  createdAt: string;
}

export interface GeneratedApp {
  id: string;
  userId: string;
  projectId: string | null;
  name: string;
  description: string;
  framework: string;
  activeVersion: number;
  files: VibeProjectFile[];
  versions: VibeCodeVersion[];
  messages: VibeChatMessage[];
  latestTestReport: VibeTestReport | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeploymentRecord {
  id: string;
  appId: string;
  userId: string;
  provider: 'vercel' | 'netlify' | 'render' | 'railway' | 'gcp_cloud_run';
  environment: 'preview' | 'production';
  status: 'pending_confirmation' | 'configuration_required' | 'deployed' | 'failed' | 'rolled_back';
  previewUrl: string | null;
  productionUrl: string | null;
  customDomain: string | null;
  sslStatus: 'not_configured' | 'pending' | 'active';
  envKeys: string[];
  logs: string[];
  confirmedByUser: boolean;
  createdAt: string;
}

export interface BusinessBrandingConfig {
  businessName: string;
  tagline: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  typographyHeading: string;
  typographyBody: string;
  logoConcept: string;
  heroHeadline: string;
  heroSubheadline: string;
  valueBullets: string[];
}

export interface CustomerBusinessGatewayConfig {
  provider: 'razorpay' | 'stripe' | 'none';
  mode: 'sandbox' | 'live';
  merchantName: string;
  publicKeyMasked: string;
  hasSecretConfigured: boolean;
  webhookConfigured: boolean;
  lastSandboxTestStatus: 'untested' | 'verified' | 'failed';
  lastSandboxTestAt: string | null;
  lastSandboxOrderId: string | null;
}

export interface LaunchChecklistItem {
  id: string;
  category: 'Security' | 'Performance' | 'Payments' | 'Operations' | 'Legal';
  title: string;
  completed: boolean;
  guidance: string;
}

export interface CustomerLaunchWorkspace {
  projectId: string;
  branding: BusinessBrandingConfig;
  businessGateway: CustomerBusinessGatewayConfig;
  checklist: LaunchChecklistItem[];
  deployments: DeploymentRecord[];
  updatedAt: string;
}

export interface AdminOverviewMetrics {
  totalUsers: number;
  activePaidSubscriptions: number;
  totalRevenueInr: number;
  totalRevenueUsd: number;
  totalProjects: number;
  totalVibeApps: number;
  totalDeployments: number;
  totalCreditsConsumed: number;
  totalTokensUsed: number;
  users: Array<{
    id: string;
    email: string;
    name: string;
    role: UserRole;
    planName: string;
    planSlug: string;
    subscriptionStatus: SubscriptionStatus;
    creditsRemaining: number;
    creditsTotal: number;
    createdAt: string;
  }>;
  recentPayments: PaymentTransaction[];
  recentDeployments: DeploymentRecord[];
  plans: SubscriptionPlan[];
}

