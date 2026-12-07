import { ThinkingLevel } from '@google/genai';
import type {
  CompetitorAnalysisOutput,
  FeasibilityAnalysisOutput,
  IdeaExpansionOutput,
  InvestorFeedbackOutput,
  MarketResearchOutput,
  MvpArchitectureOutput,
  MvpBlueprintOutput,
  PitchDeckOutput,
  StartupStateSnapshot,
} from '../../shared/types.ts';
import { generateStructuredJson } from '../services/gemini.ts';
import { reconcileFeasibilityFinancials } from '../services/financialMath.ts';
import { runLiveWebResearch } from '../services/webSearch.ts';

export interface AgentContextInput {
  projectId: string;
  startupTitle: string;
  rawIdea: string;
  targetIndustry: string;
  targetAudience: string;
  geographicMarket: string;
  businessModel: string;
  budgetTier: string;
  preferredTechStack: string;
  revisionFeedback?: string;
  state: StartupStateSnapshot;
  signal?: AbortSignal;
}

function projectBriefBlock(ctx: AgentContextInput): string {
  return `STARTUP BRIEF:
- Working Name: ${ctx.startupTitle}
- Raw Idea: ${ctx.rawIdea}
- Industry: ${ctx.targetIndustry}
- Target Audience: ${ctx.targetAudience}
- Geographic Market: ${ctx.geographicMarket}
- Preferred Business Model: ${ctx.businessModel}
- Available Budget: ${ctx.budgetTier}
- Preferred Tech Stack: ${ctx.preferredTechStack}`;
}

function feedbackBlock(revisionFeedback?: string): string {
  if (!revisionFeedback || !revisionFeedback.trim()) return '';
  return `\n\nREVISION DIRECTIVE FROM FOUNDER / INVESTOR REVIEW:\n"${revisionFeedback.trim()}"\nYou MUST directly address and incorporate this directive while keeping outputs realistic and coherent.\n`;
}

function safeUrlFromAllowed(
  candidateUrl: string | undefined,
  allowedUrls: Set<string>,
): string | undefined {
  if (!candidateUrl) return undefined;
  const trimmed = candidateUrl.trim();
  if (allowedUrls.has(trimmed)) return trimmed;
  try {
    const cHost = new URL(trimmed).hostname;
    for (const allowed of allowedUrls) {
      if (new URL(allowed).hostname === cHost) {
        return allowed;
      }
    }
  } catch {
    return undefined;
  }
  return undefined;
}

// ============================================================================
// AGENT 01 — IDEA EXPANSION AGENT
// ============================================================================
export async function runIdeaExpansionAgent(
  ctx: AgentContextInput,
): Promise<IdeaExpansionOutput> {
  const prompt = `
Transform this raw startup idea into a sharp, commercially grounded startup concept.

${projectBriefBlock(ctx)}
${ctx.state.idea_expansion ? `\nPREVIOUS CONCEPT (for iterative improvement):\n${JSON.stringify(ctx.state.idea_expansion)}` : ''}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "startupName": "Memorable, domain-authentic startup name (respect Working Name if strong)",
  "tagline": "Sharp 1-sentence value tagline under 16 words",
  "executiveSummary": "2-3 sentence executive summary of who it serves, what it solves, and how it wins",
  "problemStatement": "Specific description of the painful status-quo workflow and cost of inaction",
  "proposedSolution": "Clear explanation of how the product solves the root problem end-to-end",
  "valueProposition": "Concrete measurable outcome delivered to target customers",
  "uniqueSellingPropositions": ["USP 1", "USP 2", "USP 3", "USP 4"],
  "improvedStartupConcepts": [
    {
      "conceptName": "Refined product angle name",
      "angle": "e.g., Vertical Wedge / Workflow Automation / Compliance-First",
      "description": "How this refined concept sharpens positioning and buyer urgency"
    }
  ],
  "targetCustomers": [
    {
      "segment": "Specific buyer/user persona within the target audience",
      "painPoints": ["pain 1", "pain 2", "pain 3"],
      "willingnessToPay": "Realistic pricing expectation or budget owner",
      "acquisitionChannel": "Specific go-to-market channel"
    }
  ],
  "innovativeFeatures": [
    {
      "name": "Feature name",
      "description": "How it works and why customers care",
      "priority": "MVP Core" | "Phase 2" | "Differentiator"
    }
  ],
  "businessOpportunities": [
    {
      "title": "Commercial expansion opportunity",
      "model": "Revenue model aligned with buyer behavior",
      "description": "How this wedge scales into a durable business",
      "estimatedTimeline": "e.g., Months 1-6"
    }
  ],
  "searchKeywords": ["3 to 5 crisp web search keywords for real-time market & competitor discovery"]
}

Provide 3 improvedStartupConcepts, 3 targetCustomers, 5 innovativeFeatures, and 3 businessOpportunities.`;

  const data = await generateStructuredJson<Omit<IdeaExpansionOutput, 'generatedAt'>>({
    systemInstruction:
      'You are Agent 01 (Idea Expansion Agent), a principal startup strategist. Keep every field sharp, realistic, and tailored to the geography, industry, and budget. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  return {
    ...data,
    uniqueSellingPropositions: data.uniqueSellingPropositions || [],
    improvedStartupConcepts: data.improvedStartupConcepts || [],
    targetCustomers: data.targetCustomers || [],
    innovativeFeatures: data.innovativeFeatures || [],
    businessOpportunities: data.businessOpportunities || [],
    searchKeywords: data.searchKeywords || [],
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 02 — MARKET RESEARCH AGENT (Real-Time Google Search Grounded)
// ============================================================================
export async function runMarketResearchAgent(
  ctx: AgentContextInput,
): Promise<MarketResearchOutput> {
  const idea = ctx.state.idea_expansion;
  const topic = idea
    ? `${idea.startupName} (${idea.tagline}) — ${idea.searchKeywords?.join(', ') || ctx.targetIndustry} in ${ctx.geographicMarket}`
    : `${ctx.rawIdea} (${ctx.targetIndustry}, ${ctx.geographicMarket})`;

  const webBundle = await runLiveWebResearch({
    cacheKey: `market:${ctx.projectId}:${ctx.targetIndustry}:${ctx.geographicMarket}:${idea?.searchKeywords?.[0] || ctx.rawIdea.slice(0, 60)}`,
    topic,
    researchGoal: `Perform real-time 2025-2026 Google market research for: "${
      idea?.executiveSummary || ctx.rawIdea
    }" targeting ${ctx.targetAudience} in ${ctx.geographicMarket}. Gather current market demand evidence, market size and growth drivers if reported in credible sources, industry trends, customer pain points, and publication dates/years whenever available.`,
    tavilyQuery: `${idea?.searchKeywords?.[0] || ctx.targetIndustry} ${ctx.geographicMarket} market demand trends size 2025 2026`,
    signal: ctx.signal,
  });

  const allowedUrls = new Set(webBundle.sources.map((s) => s.url));
  const sourcesDigest =
    webBundle.sources.length > 0
      ? webBundle.sources
          .map(
            (s, idx) =>
              `[${idx + 1}] ${s.title} | URL: ${s.url}${s.publicationDate ? ` | Published: ${s.publicationDate}` : ''}`,
          )
          .join('\n')
      : 'No live external web citations were returned.';

  const prompt = `
Synthesize an evidence-based Market Research report using ONLY the live web briefing below.
STRICT HONESTY RULE: Never invent URLs, never fabricate market size numbers as verified facts, and explicitly mark any unsourced estimate as "ai_estimate" or "ai_synthesis".

${projectBriefBlock(ctx)}

LIVE WEB SEARCH BRIEFING (Retrieved ${webBundle.retrievedAt}):
${webBundle.briefingText || 'Live search returned no narrative briefing.'}

VERIFIED WEB SOURCES (ONLY cite URLs from this exact list):
${sourcesDigest}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "overview": "Executive market research synthesis grounded in retrieved findings",
  "marketSizeAndGrowth": {
    "summary": "Market size and growth outlook—cite real retrieved figures if present, or clearly state directional estimate",
    "growthDrivers": ["driver 1", "driver 2", "driver 3"],
    "dataBasis": "verified_web" | "ai_estimate"
  },
  "customerPainPoints": [
    {
      "painPoint": "Specific customer problem observed in market",
      "severity": "High" | "Medium" | "Emerging",
      "evidence": "Evidence from search briefing or domain context"
    }
  ],
  "marketTrends": [
    {
      "trend": "Current industry trend",
      "evidence": "Concrete finding from web briefing or honest AI synthesis",
      "impact": "High" | "Medium" | "Emerging",
      "dataBasis": "verified_web" | "ai_synthesis",
      "sourceUrl": "Exact URL from VERIFIED WEB SOURCES if verified_web, else omit",
      "sourceTitle": "Matching title if verified_web",
      "publicationDate": "Publication date or year if mentioned in source, else 'Not listed'"
    }
  ],
  "targetSegments": [
    {
      "segmentName": "Target market segment",
      "profile": "Buyer characteristics and operational context",
      "demandSignal": "Concrete evidence of urgency or budget",
      "estimatedSizeNote": "Sizing note clearly labeled as sourced or directional estimate",
      "dataBasis": "verified_web" | "ai_estimate"
    }
  ],
  "customerDemandAnalysis": "Detailed evaluation of demand pull, urgency, and adoption friction",
  "marketOpportunities": [
    {
      "opportunity": "Actionable market opportunity",
      "whyNow": "Timing catalyst",
      "entryBarrier": "Low" | "Medium" | "High"
    }
  ]
}

Provide 4 customerPainPoints, 4 marketTrends, 3 targetSegments, and 3 marketOpportunities.`;

  const data = await generateStructuredJson<
    Omit<MarketResearchOutput, 'searchAvailability' | 'verifiedSources' | 'retrievedAt' | 'generatedAt'>
  >({
    systemInstruction:
      'You are Agent 02 (Market Research Agent). Strictly separate sourced web findings from AI estimates and never invent URLs or statistics. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  const sanitizedTrends = (data.marketTrends || []).map((t) => {
    const validUrl = safeUrlFromAllowed(t.sourceUrl, allowedUrls);
    return {
      ...t,
      dataBasis: validUrl ? ('verified_web' as const) : ('ai_synthesis' as const),
      sourceUrl: validUrl,
      sourceTitle: validUrl ? t.sourceTitle : undefined,
      publicationDate: t.publicationDate || 'Not listed',
    };
  });

  return {
    overview: data.overview || '',
    retrievedAt: webBundle.retrievedAt,
    marketSizeAndGrowth: data.marketSizeAndGrowth || {
      summary: 'Directional analysis based on available domain context.',
      growthDrivers: [],
      dataBasis: 'ai_estimate',
    },
    customerPainPoints: data.customerPainPoints || [],
    marketTrends: sanitizedTrends,
    targetSegments: data.targetSegments || [],
    customerDemandAnalysis: data.customerDemandAnalysis || '',
    marketOpportunities: data.marketOpportunities || [],
    searchAvailability: {
      webSearchActive: webBundle.webSearchActive,
      provider: webBundle.provider,
      limitationNotice: webBundle.limitationNotice,
    },
    verifiedSources: webBundle.sources,
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 03 — COMPETITOR ANALYSIS AGENT (Real-Time Google Search Grounded)
// ============================================================================
export async function runCompetitorAnalysisAgent(
  ctx: AgentContextInput,
): Promise<CompetitorAnalysisOutput> {
  const idea = ctx.state.idea_expansion;
  const focus = idea
    ? `${idea.startupName}: ${idea.tagline}. Problem: ${idea.problemStatement}`
    : ctx.rawIdea;

  const webBundle = await runLiveWebResearch({
    cacheKey: `competitors:${ctx.projectId}:${ctx.targetIndustry}:${idea?.searchKeywords?.[0] || ctx.rawIdea.slice(0, 60)}`,
    topic: `${focus} (${ctx.geographicMarket})`,
    researchGoal: `Identify 4 to 5 real, currently operating commercial competitors solving this problem: "${focus}" in ${ctx.geographicMarket}. Report their real official website, market positioning, key features, public pricing tiers if available, strengths, and known weaknesses or customer complaints.`,
    tavilyQuery: `${idea?.searchKeywords?.slice(0, 2).join(' ') || ctx.targetIndustry} competitors pricing alternatives`,
    signal: ctx.signal,
  });

  const allowedUrls = new Set(webBundle.sources.map((s) => s.url));
  const sourcesDigest =
    webBundle.sources.length > 0
      ? webBundle.sources
          .map(
            (s, idx) =>
              `[${idx + 1}] ${s.title} | URL: ${s.url}${s.publicationDate ? ` | Published: ${s.publicationDate}` : ''}`,
          )
          .join('\n')
      : 'No live external web citations were returned.';

  const prompt = `
Build a factual Competitor Intelligence report based ONLY on real existing companies. NEVER invent fictional competitor companies.

${projectBriefBlock(ctx)}

LIVE COMPETITOR BRIEFING (Retrieved ${webBundle.retrievedAt}):
${webBundle.briefingText || 'Live search returned no narrative briefing.'}

VERIFIED WEB SOURCES (ONLY cite URLs from this list for sourceUrl):
${sourcesDigest}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "landscapeSummary": "Concise synthesis of competitive intensity, incumbent patterns, and opening wedges",
  "competitors": [
    {
      "name": "Real company/product name",
      "website": "Official https:// website URL or empty string if uncertain",
      "category": "Direct" | "Indirect" | "Adjacent",
      "positioning": "How they position themselves in the market",
      "summary": "What the product does",
      "keyFeatures": ["feature 1", "feature 2", "feature 3"],
      "pricingModel": "Public pricing summary or 'Custom enterprise / pricing not publicly listed'",
      "pricingBasis": "verified_web" | "ai_estimate",
      "strengths": ["strength 1", "strength 2"],
      "weaknesses": ["weakness 1", "weakness 2"],
      "sourceUrl": "Exact URL from VERIFIED WEB SOURCES if available",
      "publicationDate": "Date/year if mentioned, else 'Not listed'"
    }
  ],
  "comparisonMatrix": [
    {
      "capability": "Critical buyer capability",
      "ourStartup": "Our planned advantage or workflow",
      "competitorCoverage": {
        "Real Competitor 1": "Yes / Partial / No — concise note"
      }
    }
  ],
  "marketGaps": [
    {
      "gap": "Underserved market gap",
      "evidence": "Why incumbents miss this need",
      "opportunityLever": "How we win this gap"
    }
  ],
  "differentiationStrategies": [
    {
      "strategy": "Differentiation wedge",
      "executionPlan": "Concrete product & GTM execution",
      "defensibility": "Long-term moat mechanism"
    }
  ]
}

Provide 4 real competitors, 5 comparisonMatrix rows (with exact competitor names as keys in competitorCoverage), 3 marketGaps, and 3 differentiationStrategies.`;

  const data = await generateStructuredJson<
    Omit<CompetitorAnalysisOutput, 'searchAvailability' | 'verifiedSources' | 'retrievedAt' | 'generatedAt'>
  >({
    systemInstruction:
      'You are Agent 03 (Competitor Analysis Agent). Report only real companies, never invent fake URLs, and distinguish verified public pricing from estimates. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  const sanitizedCompetitors = (data.competitors || []).map((c) => ({
    ...c,
    positioning: c.positioning || c.category,
    website: c.website && /^https?:\/\//i.test(c.website.trim()) ? c.website.trim() : '',
    sourceUrl: safeUrlFromAllowed(c.sourceUrl, allowedUrls),
    publicationDate: c.publicationDate || 'Not listed',
  }));

  return {
    landscapeSummary: data.landscapeSummary || '',
    retrievedAt: webBundle.retrievedAt,
    competitors: sanitizedCompetitors,
    comparisonMatrix: data.comparisonMatrix || [],
    marketGaps: data.marketGaps || [],
    differentiationStrategies: data.differentiationStrategies || [],
    searchAvailability: {
      webSearchActive: webBundle.webSearchActive,
      provider: webBundle.provider,
      limitationNotice: webBundle.limitationNotice,
    },
    verifiedSources: webBundle.sources,
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 04 — BUSINESS FEASIBILITY AGENT
// ============================================================================
export async function runFeasibilityAnalysisAgent(
  ctx: AgentContextInput,
): Promise<FeasibilityAnalysisOutput> {
  const prompt = `
Perform a realistic Technical, Financial, and Business Feasibility evaluation for this startup.
CRITICAL: Clearly distinguish sourced facts from AI-modeled estimates and assumptions.

${projectBriefBlock(ctx)}

IDEA EXPANSION CONTEXT:
${JSON.stringify(
    ctx.state.idea_expansion
      ? {
          startupName: ctx.state.idea_expansion.startupName,
          tagline: ctx.state.idea_expansion.tagline,
          targetCustomers: ctx.state.idea_expansion.targetCustomers,
          businessOpportunities: ctx.state.idea_expansion.businessOpportunities,
        }
      : {},
  )}

MARKET RESEARCH SUMMARY:
${JSON.stringify(
    ctx.state.market_research
      ? {
          overview: ctx.state.market_research.overview,
          webSearchActive: ctx.state.market_research.searchAvailability.webSearchActive,
          verifiedSourceCount: ctx.state.market_research.verifiedSources.length,
          marketSizeAndGrowth: ctx.state.market_research.marketSizeAndGrowth,
        }
      : {},
  )}

COMPETITOR SUMMARY:
${JSON.stringify(
    ctx.state.competitor_analysis
      ? {
          landscapeSummary: ctx.state.competitor_analysis.landscapeSummary,
          competitors: ctx.state.competitor_analysis.competitors.map((c) => ({
            name: c.name,
            pricingModel: c.pricingModel,
            pricingBasis: c.pricingBasis,
          })),
        }
      : {},
  )}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "methodologyDisclaimer": "Clear 2-sentence disclosure separating retrieved market evidence from AI-modeled financial assumptions",
  "overallVerdict": "Strong Proceed" | "Proceed with Caution" | "Requires Pivot",
  "executiveAssessment": "2-3 sentence candid feasibility assessment aligned with available budget",
  "technical": {
    "rating": "High" | "Moderate" | "Complex",
    "summary": "Technical feasibility summary incorporating preferred tech stack",
    "requiredTechnologies": [
      { "layer": "Frontend / Backend / AI / Infra / Data", "technology": "Specific technology", "maturity": "Proven" | "Emerging" | "Experimental" }
    ],
    "developmentComplexity": "Concrete complexity analysis",
    "mvpBuildTimeWeeks": 10,
    "infrastructureRequirements": ["infra item 1", "infra item 2", "infra item 3"],
    "technicalRisks": [
      { "risk": "Specific technical risk", "severity": "High" | "Medium" | "Low", "mitigation": "Concrete mitigation" }
    ]
  },
  "financial": {
    "rating": "Viable" | "Tight Margins" | "Capital Intensive",
    "summary": "Financial feasibility aligned with budget tier and business model",
    "estimatedMvpCostUsd": 35000,
    "monthlyOpExUsd": 4200,
    "costBreakdown": [
      { "category": "Cloud & Compute / AI APIs / Engineering / GTM / Compliance", "monthlyEstimateUsd": 1200, "basis": "ai_estimate" | "verified_benchmark", "notes": "Assumption note" }
    ],
    "revenueModels": [
      { "model": "Revenue model", "description": "How revenue is captured", "fitRationale": "Why it fits buyers" }
    ],
    "pricingStrategies": [
      { "tierName": "Starter / Growth / Enterprise", "monthlyPriceUsd": 79, "targetCustomer": "Target tier buyer", "includedValue": "Concrete limits & value" }
    ],
    "breakEvenAssumptions": {
      "estimatedBreakEvenMonth": 11,
      "targetPayingCustomers": 95,
      "estimatedArpuUsd": 110,
      "estimatedCacUsd": 280,
      "assumptionsNote": "Transparent AI-modeled unit economics assumptions"
    },
    "monthlyProjections": [
      { "month": "M1", "revenueUsd": 0, "expensesUsd": 4200, "netCashflowUsd": -4200, "customers": 0 }
    ]
  },
  "business": {
    "rating": "Strong" | "Moderate" | "Challenging",
    "summary": "Commercial and operational viability summary",
    "marketDemandEvidence": "Summary citing verified research or honest domain estimate",
    "demandBasis": "verified_web" | "ai_estimate",
    "operationalChallenges": ["operational challenge 1", "operational challenge 2", "operational challenge 3"],
    "customerAcquisitionPlan": ["channel 1", "channel 2", "channel 3"],
    "scalabilityAssessment": "Gross margin and operational leverage profile",
    "businessRisks": [
      { "risk": "Business risk", "severity": "High" | "Medium" | "Low", "mitigation": "Mitigation" }
    ]
  },
  "verifiedVsEstimatedLedger": [
    {
      "claim": "Specific figure or assumption",
      "classification": "Verified Source" | "AI Estimate",
      "sourceOrAssumption": "Source or modeling rationale"
    }
  ]
}

Provide 12 sequential months ("M1" through "M12") in monthlyProjections, 3 pricingStrategies, 4-5 costBreakdown items, 3 operationalChallenges, and 6 verifiedVsEstimatedLedger entries.`;

  const data = await generateStructuredJson<Omit<FeasibilityAnalysisOutput, 'generatedAt'>>({
    systemInstruction:
      'You are Agent 04 (Business Feasibility Agent), a startup CFO and technical feasibility analyst. Be realistic, conservative, and explicitly distinguish sourced facts from AI estimates. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  const reconciled = reconcileFeasibilityFinancials(data);

  return {
    ...reconciled,
    business: {
      ...reconciled.business,
      operationalChallenges: reconciled.business?.operationalChallenges || [],
    },
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 05 — MVP ARCHITECTURE AGENT
// ============================================================================
export async function runMvpArchitectureAgent(
  ctx: AgentContextInput,
): Promise<MvpArchitectureOutput> {
  const prompt = `
Design a complete, production-ready MVP System Architecture tailored to this startup's functional scope, budget, and preferred technology stack.

${projectBriefBlock(ctx)}

IDEA EXPANSION CONTEXT:
${JSON.stringify(
    ctx.state.idea_expansion
      ? {
          startupName: ctx.state.idea_expansion.startupName,
          proposedSolution: ctx.state.idea_expansion.proposedSolution,
          innovativeFeatures: ctx.state.idea_expansion.innovativeFeatures,
        }
      : {},
  )}

TECHNICAL FEASIBILITY CONTEXT:
${JSON.stringify(ctx.state.feasibility_analysis?.technical || {})}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "architectureSummary": "2-3 sentence architectural philosophy optimized for fast, secure MVP launch",
  "techStack": [
    {
      "layer": "Frontend" | "Backend" | "Database" | "AI / Orchestration" | "Infrastructure" | "Auth & Security",
      "technology": "Recommended stack aligned with founder preference where suitable",
      "rationale": "Why this technology fits this startup MVP",
      "alternativesConsidered": "Alternative considered and trade-off"
    }
  ],
  "diagramNodes": [
    {
      "id": "web_client",
      "label": "React + TypeScript App",
      "layer": "Client" | "API" | "AI" | "Data" | "External",
      "description": "Concise responsibility"
    }
  ],
  "diagramEdges": [
    { "from": "web_client", "to": "api_service", "label": "HTTPS JSON / SSE" }
  ],
  "mermaidDiagram": "Valid Mermaid flowchart TD string depicting all nodes and flows",
  "databaseSchema": [
    {
      "tableName": "organizations",
      "purpose": "Table purpose",
      "columns": [
        { "name": "id", "type": "UUID", "constraints": "PRIMARY KEY" }
      ]
    }
  ],
  "apiSpecifications": [
    {
      "method": "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
      "path": "/api/v1/resource",
      "summary": "Endpoint purpose",
      "authRequired": true,
      "requestExample": "{ \\"input\\": \\"sample\\" }",
      "responseExample": "{ \\"id\\": \\"123\\", \\"status\\": \\"ok\\" }"
    }
  ],
  "implementationMilestones": [
    {
      "phase": "Phase 1: Foundation & Auth",
      "durationWeeks": "Weeks 1-2",
      "deliverables": ["deliverable 1", "deliverable 2", "deliverable 3"],
      "exitCriteria": "Concrete verification milestone"
    }
  ]
}

Include all 6 techStack layers, 6-8 diagramNodes across Client/API/AI/Data/External with matching diagramEdges, 4-5 databaseSchema tables, 5-6 apiSpecifications, and 4 implementationMilestones.`;

  const data = await generateStructuredJson<Omit<MvpArchitectureOutput, 'generatedAt'>>({
    systemInstruction:
      'You are Agent 05 (MVP Architecture Agent), a Principal Systems Architect. Design pragmatic, scalable MVP architectures with clear implementation milestones. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  return {
    architectureSummary: data.architectureSummary || '',
    techStack: data.techStack || [],
    diagramNodes: data.diagramNodes || [],
    diagramEdges: data.diagramEdges || [],
    mermaidDiagram: data.mermaidDiagram || '',
    databaseSchema: data.databaseSchema || [],
    apiSpecifications: data.apiSpecifications || [],
    implementationMilestones: data.implementationMilestones || [],
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 06 — MVP BLUEPRINT GENERATOR (Replaces Code Downloader)
// ============================================================================
export async function runMvpBlueprintAgent(
  ctx: AgentContextInput,
): Promise<MvpBlueprintOutput> {
  const prompt = `
Generate a comprehensive, actionable **MVP Blueprint** for building, testing, and launching this startup product. This blueprint will be displayed directly inside an executive SaaS intelligence workspace—make every section rich, concrete, and tailored specifically to this venture (no generic boilerplate).

${projectBriefBlock(ctx)}

IDEA & CORE FEATURES:
${JSON.stringify(
    ctx.state.idea_expansion
      ? {
          startupName: ctx.state.idea_expansion.startupName,
          proposedSolution: ctx.state.idea_expansion.proposedSolution,
          targetCustomers: ctx.state.idea_expansion.targetCustomers.map((c) => c.segment),
          innovativeFeatures: ctx.state.idea_expansion.innovativeFeatures,
        }
      : {},
  )}

MVP ARCHITECTURE CONTEXT:
${JSON.stringify(
    ctx.state.mvp_architecture
      ? {
          architectureSummary: ctx.state.mvp_architecture.architectureSummary,
          techStack: ctx.state.mvp_architecture.techStack.map((t) => `${t.layer}: ${t.technology}`),
          databaseSchema: ctx.state.mvp_architecture.databaseSchema.map((d) => d.tableName),
          apiSpecifications: ctx.state.mvp_architecture.apiSpecifications.map(
            (a) => `${a.method} ${a.path}`,
          ),
        }
      : {},
  )}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact 13-section schema:
{
  "productOverview": {
    "title": "MVP Product Name & Edition",
    "mission": "Clear 2-sentence product mission for v1",
    "coreHypothesis": "What primary user behavior or ROI hypothesis this MVP validates",
    "targetLaunchScope": "Exact launch boundary—what is in v1 vs explicitly deferred"
  },
  "coreFeatures": [
    {
      "name": "Core MVP Feature",
      "priority": "P0 Must-Have" | "P1 Launch" | "P2 Fast-Follow",
      "userValue": "Direct measurable value to the user",
      "acceptanceCriteria": "Testable definition of done"
    }
  ],
  "userJourney": [
    {
      "stage": "1. Onboarding / 2. First Value / 3. Daily Workflow / 4. Collaboration / 5. Retention",
      "userAction": "What the user does",
      "systemResponse": "How the application responds",
      "successMetric": "Measurable activation or engagement KPI"
    }
  ],
  "applicationWorkflow": [
    {
      "stepNumber": 1,
      "stepName": "Workflow step title",
      "actor": "User / Frontend / API / AI Pipeline / Database",
      "dataFlow": "Payload or state transformation",
      "outcome": "Resulting state or user output"
    }
  ],
  "frontendArchitecture": {
    "framework": "Frontend framework & build setup",
    "stateManagement": "Client & server state strategy",
    "stylingSystem": "Design system & responsive strategy",
    "keyScreens": [
      { "screenName": "Screen title", "route": "/route-path", "purpose": "What users accomplish here" }
    ],
    "performanceConsiderations": ["perf item 1", "perf item 2", "perf item 3"]
  },
  "backendArchitecture": {
    "runtimeAndFramework": "Backend runtime & API framework",
    "servicePattern": "Modular service / orchestrator architecture",
    "authenticationStrategy": "AuthN / AuthZ & session design",
    "asyncAndBackgroundJobs": "Queue, SSE streaming, or async worker pattern",
    "securityControls": ["control 1", "control 2", "control 3"]
  },
  "databaseSchema": [
    {
      "tableName": "table_name",
      "description": "Entity stored",
      "primaryKey": "id (UUID)",
      "keyColumns": ["col1 (TEXT)", "col2 (TIMESTAMPTZ)", "col3 (JSONB)"],
      "relationships": "Foreign key relationships"
    }
  ],
  "apiEndpoints": [
    {
      "method": "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
      "path": "/api/v1/example",
      "purpose": "Endpoint responsibility",
      "auth": "Bearer JWT / Role-checked / Public",
      "payloadSummary": "Request & response contract summary"
    }
  ],
  "technologyRecommendations": [
    {
      "category": "Frontend / Backend / Database / AI / Hosting / Observability",
      "recommendedTool": "Specific tool",
      "whyRecommended": "Practical engineering rationale"
    }
  ],
  "developmentRoadmap": [
    {
      "sprintOrPhase": "Sprint 1-2: Core Foundation",
      "timeframe": "Weeks 1-2",
      "focusArea": "Primary engineering focus",
      "keyDeliverables": ["deliverable 1", "deliverable 2", "deliverable 3"]
    }
  ],
  "estimatedTimeline": {
    "totalWeeks": 10,
    "recommendedTeam": "e.g., 1 Full-Stack Engineer, 1 AI/Backend Engineer, 0.5 Product Designer",
    "assumptions": "Transparent timeline assumptions",
    "criticalPathRisks": ["risk 1", "risk 2", "risk 3"]
  },
  "testingStrategy": {
    "unitTesting": "Unit testing scope and tooling",
    "integrationTesting": "API & DB integration testing approach",
    "endToEndTesting": "Critical user journey E2E coverage",
    "aiAndQualityValidation": "Prompt/agent evaluation and regression checks",
    "securityAndLoadTesting": "Auth, input validation, and concurrency benchmarks"
  },
  "deploymentStrategy": {
    "hostingPlatform": "Recommended cloud platform",
    "ciCdPipeline": "Automated build, test, and deploy pipeline",
    "environments": ["Local Dev", "Staging", "Production"],
    "monitoringAndObservability": "Logs, metrics, alerts, and latency tracking",
    "rollbackAndScalingPlan": "Zero-downtime deploys, backups, and horizontal scaling"
  }
}

Include 5 coreFeatures, 5 userJourney stages, 5 applicationWorkflow steps, 4 keyScreens, 4 databaseSchema tables, 6 apiEndpoints, 6 technologyRecommendations, and 4 developmentRoadmap phases.`;

  const data = await generateStructuredJson<Omit<MvpBlueprintOutput, 'generatedAt'>>({
    systemInstruction:
      'You are Agent 06 (MVP Blueprint Generator), a VP of Engineering and Staff Product Architect. Output a complete, ultra-practical, startup-specific MVP engineering and launch blueprint as valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  return {
    ...data,
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 07 — PITCH DECK GENERATOR (12 Investor Slides)
// ============================================================================
export async function runPitchDeckAgent(
  ctx: AgentContextInput,
): Promise<PitchDeckOutput> {
  const prompt = `
Compile a compelling, disciplined 12-slide investor pitch deck synthesized from all upstream agents.
Every metricHighlight MUST honestly specify "Verified" (backed by live search) or "AI Estimate".

${projectBriefBlock(ctx)}

UPSTREAM INTELLIGENCE:
- Idea: ${JSON.stringify(ctx.state.idea_expansion || {})}
- Market Research: ${JSON.stringify(
    ctx.state.market_research
      ? {
          overview: ctx.state.market_research.overview,
          marketSizeAndGrowth: ctx.state.market_research.marketSizeAndGrowth,
          verifiedSourceCount: ctx.state.market_research.verifiedSources.length,
        }
      : {},
  )}
- Competitors: ${JSON.stringify(
    ctx.state.competitor_analysis
      ? {
          landscapeSummary: ctx.state.competitor_analysis.landscapeSummary,
          competitors: ctx.state.competitor_analysis.competitors.map((c) => c.name),
          differentiationStrategies: ctx.state.competitor_analysis.differentiationStrategies,
        }
      : {},
  )}
- Feasibility: ${JSON.stringify(
    ctx.state.feasibility_analysis
      ? {
          overallVerdict: ctx.state.feasibility_analysis.overallVerdict,
          financial: {
            estimatedMvpCostUsd: ctx.state.feasibility_analysis.financial.estimatedMvpCostUsd,
            monthlyOpExUsd: ctx.state.feasibility_analysis.financial.monthlyOpExUsd,
            pricingStrategies: ctx.state.feasibility_analysis.financial.pricingStrategies,
            breakEvenAssumptions: ctx.state.feasibility_analysis.financial.breakEvenAssumptions,
          },
        }
      : {},
  )}
- MVP Blueprint: ${JSON.stringify(
    ctx.state.mvp_prototyping
      ? {
          productOverview: ctx.state.mvp_prototyping.productOverview,
          estimatedTimeline: ctx.state.mvp_prototyping.estimatedTimeline,
        }
      : {},
  )}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "deckTitle": "Startup Name — Investor Pitch Deck",
  "tagline": "Sharp 1-line investor tagline",
  "targetRaiseAmount": "e.g., $750,000 Pre-Seed (AI Estimate)",
  "fundingStage": "Pre-Seed / Seed",
  "slides": [
    {
      "slideNumber": 1,
      "title": "Exact required slide title",
      "subtitle": "Crisp slide subheadline",
      "keyMessage": "1 bold takeaway sentence",
      "bullets": ["Concise bullet 1", "Bullet 2", "Bullet 3", "Bullet 4"],
      "metricHighlight": {
        "label": "Short metric label",
        "value": "Metric value",
        "basis": "Verified" | "AI Estimate"
      },
      "speakerNotes": "2-3 sentences of founder delivery coaching",
      "visualLayout": "hero" | "split" | "grid" | "comparison" | "metrics" | "timeline"
    }
  ]
}

Output EXACTLY 12 slides in this exact order:
1. Startup Overview
2. Problem Statement
3. Proposed Solution
4. Market Opportunity
5. Target Audience
6. Competitor Analysis
7. Business Model
8. Revenue Strategy
9. MVP Architecture & Blueprint
10. Financial Projections
11. Growth Strategy
12. Funding Requirements`;

  const data = await generateStructuredJson<Omit<PitchDeckOutput, 'generatedAt'>>({
    systemInstruction:
      'You are Agent 07 (Pitch Deck Generator), an early-stage fundraising strategist. Produce crisp, scannable, investor-grade slides with honest Verified vs AI Estimate labeling. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  return {
    ...data,
    slides: data.slides || [],
    generatedAt: new Date().toISOString(),
  };
}

// ============================================================================
// AGENT 08 — INVESTOR FEEDBACK AGENT
// ============================================================================
export async function runInvestorFeedbackAgent(
  ctx: AgentContextInput,
): Promise<InvestorFeedbackOutput> {
  const prompt = `
Conduct a sharp, realistic Venture Capital Investment Committee evaluation of this startup package. Be candid, analytical, and specific—highlight concrete weaknesses, financial risks, scalability constraints, and actionable improvements.

${projectBriefBlock(ctx)}

STARTUP PACKAGE:
- Idea: ${JSON.stringify(ctx.state.idea_expansion || {})}
- Market Research: ${JSON.stringify(
    ctx.state.market_research
      ? {
          overview: ctx.state.market_research.overview,
          webSearchActive: ctx.state.market_research.searchAvailability.webSearchActive,
          verifiedSourceCount: ctx.state.market_research.verifiedSources.length,
        }
      : {},
  )}
- Competitors: ${JSON.stringify(
    ctx.state.competitor_analysis
      ? {
          landscapeSummary: ctx.state.competitor_analysis.landscapeSummary,
          competitors: ctx.state.competitor_analysis.competitors.map((c) => c.name),
        }
      : {},
  )}
- Feasibility: ${JSON.stringify(
    ctx.state.feasibility_analysis
      ? {
          overallVerdict: ctx.state.feasibility_analysis.overallVerdict,
          financial: ctx.state.feasibility_analysis.financial.breakEvenAssumptions,
          businessRating: ctx.state.feasibility_analysis.business.rating,
        }
      : {},
  )}
- Blueprint Timeline: ${JSON.stringify(ctx.state.mvp_prototyping?.estimatedTimeline || {})}
- Pitch Deck Raise: ${ctx.state.pitch_deck?.targetRaiseAmount || 'Not specified'}
${feedbackBlock(ctx.revisionFeedback)}

Return a single JSON object matching this exact schema:
{
  "investorPersona": {
    "name": "Marcus Vance",
    "title": "General Partner, Seed & Early Enterprise",
    "fundFocus": "B2B SaaS, Applied AI & Vertical Platforms ($500K-$3M checks)"
  },
  "investmentVerdict": "Strong Interest" | "Follow Closely" | "Pass for Now",
  "readinessSummary": "3-sentence candid IC memo summarizing investment readiness and core conviction drivers",
  "businessPotential": {
    "strengths": ["strength 1", "strength 2", "strength 3"],
    "marketTimingAssessment": "Candid evaluation of market opportunity and 'why now'",
    "scalabilityView": "Analysis of unit economics, gross margins, and distribution scalability"
  },
  "weaknessesAndRisks": [
    {
      "area": "Distribution / Defensibility / Financial Risk / Execution / Compliance",
      "severity": "Critical" | "Moderate" | "Watch",
      "critique": "Specific sharp critique grounded in this venture's plan",
      "impactOnFundraising": "How this affects investor conviction"
    }
  ],
  "challengingQuestions": [
    {
      "question": "Tough partner-meeting question",
      "whyInvestorsAsk": "Underlying diligence risk",
      "suggestedAnswerDirection": "How the founder should validate and strengthen their response"
    }
  ],
  "actionableImprovements": [
    {
      "id": "imp_1",
      "targetAgent": "idea_expansion" | "market_research" | "competitor_analysis" | "feasibility_analysis" | "mvp_architecture" | "mvp_prototyping" | "pitch_deck",
      "title": "Concrete improvement title",
      "recommendation": "Specific revision to execute in the next version",
      "expectedImpact": "Expected improvement in investment readiness"
    }
  ]
}

Provide 4 weaknessesAndRisks, 5 challengingQuestions, and 5 actionableImprovements.`;

  const data = await generateStructuredJson<Omit<InvestorFeedbackOutput, 'generatedAt'>>({
    systemInstruction:
      'You are Agent 08 (Investor Feedback Agent), a disciplined Seed/Series A VC General Partner. Provide honest, constructive, high-signal due diligence. Return valid JSON only.',
    prompt,
    thinkingLevel: ThinkingLevel.LOW,
    signal: ctx.signal,
  });

  return {
    ...data,
    generatedAt: new Date().toISOString(),
  };
}
