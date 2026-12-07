import { ArrowRight, BookOpen, Loader2, Play } from 'lucide-react';
import { useState } from 'react';

interface CreateStartupViewProps {
  onCreateProject: (input: {
    title?: string;
    rawIdea: string;
    targetIndustry: string;
    targetAudience: string;
    geographicMarket: string;
    businessModel: string;
    budgetTier: string;
    preferredTechStack: string;
    autoRunAll: boolean;
  }) => Promise<void>;
  isSubmitting: boolean;
}

const INDUSTRIES = [
  'B2B SaaS & Productivity',
  'Healthcare & Clinical Ops',
  'FinTech & Compliance',
  'Developer Tools & Infrastructure',
  'ClimateTech & Energy',
  'Supply Chain & Logistics',
  'EdTech & Workforce Training',
  'E-Commerce & Retail Tech',
];

const GEOGRAPHIC_MARKETS = [
  'India & Asia-Pacific',
  'North America (US & Canada)',
  'Europe (UK & EU)',
  'North America & Europe',
  'Global English-Speaking',
  'Middle East & Southeast Asia',
];

const BUSINESS_MODELS = [
  'B2B SaaS Subscription (Tiered)',
  'Usage-Based / Consumption API',
  'Enterprise Annual Licensing',
  'B2B2C Marketplace / Transaction Fee',
  'Freemium + Pro Self-Serve',
  'Hybrid Platform + Implementation Services',
];

const BUDGET_TIERS = [
  'Bootstrap ($10k–$35k)',
  'Pre-Seed ($50k–$150k)',
  'Seed ($250k–$1M)',
  'Series A Venture ($1M+)',
];

const STARTER_EXAMPLES = [
  {
    title: 'ClinicFlow Prior-Auth AI',
    industry: 'Healthcare & Clinical Ops',
    audience: 'Independent outpatient specialty clinics & billing managers (15–150 staff)',
    geo: 'North America (US & Canada)',
    model: 'B2B SaaS Subscription (Tiered)',
    budget: 'Pre-Seed ($50k–$150k)',
    stack: 'React, TypeScript, Python FastAPI, PostgreSQL, Gemini API',
    accent: 'text-green-700',
    idea: 'An autonomous AI workflow platform for independent outpatient clinics that extracts clinical evidence from EHR notes, matches payer-specific prior authorization rules, drafts appeal letters automatically, and tracks claim approvals to eliminate administrative denials.',
  },
  {
    title: 'BharatFreight Detention Shield',
    industry: 'Supply Chain & Logistics',
    audience: 'Mid-size regional fleet operators (25–300 trucks) and freight dispatchers',
    geo: 'India & Asia-Pacific',
    model: 'Usage-Based / Consumption API',
    budget: 'Bootstrap ($10k–$35k)',
    stack: 'React, TypeScript, FastAPI, PostgreSQL, Redis',
    accent: 'text-amber-700',
    idea: 'A real-time logistics intelligence platform for regional fleet operators that ingests GPS telematics and warehouse gate schedules to predict loading-dock detention delays, automatically documents detention fee evidence, and routes drivers to faster hubs.',
  },
  {
    title: 'FinAudit Continuous Compliance',
    industry: 'FinTech & Compliance',
    audience: 'CTOs and security leads at Series A–B fintech companies',
    geo: 'Global English-Speaking',
    model: 'Enterprise Annual Licensing',
    budget: 'Seed ($250k–$1M)',
    stack: 'React, TypeScript, Python FastAPI, PostgreSQL, Cloud Run',
    accent: 'text-pink-700',
    idea: 'An automated engineering compliance platform that continuously monitors cloud infrastructure, pull requests, and database access policies for growing fintechs, automatically compiling auditor-ready SOC 2 and RBI/PCI-DSS evidence packages before deployment.',
  },
];

export function CreateStartupView({
  onCreateProject,
  isSubmitting,
}: CreateStartupViewProps) {
  const [title, setTitle] = useState('');
  const [rawIdea, setRawIdea] = useState('');
  const [targetIndustry, setTargetIndustry] = useState(INDUSTRIES[0]);
  const [targetAudience, setTargetAudience] = useState('');
  const [geographicMarket, setGeographicMarket] = useState(GEOGRAPHIC_MARKETS[0]);
  const [businessModel, setBusinessModel] = useState(BUSINESS_MODELS[0]);
  const [budgetTier, setBudgetTier] = useState(BUDGET_TIERS[1]);
  const [preferredTechStack, setPreferredTechStack] = useState(
    'React, TypeScript, Python FastAPI, PostgreSQL',
  );
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (autoRunAll: boolean) => {
    setFormError(null);
    if (rawIdea.trim().length < 15) {
      setFormError(
        'Please describe your startup idea in at least 15 characters so the 8 agents have concrete context.',
      );
      return;
    }
    try {
      await onCreateProject({
        title: title.trim() || undefined,
        rawIdea: rawIdea.trim(),
        targetIndustry,
        targetAudience: targetAudience.trim() || 'SMB & Mid-Market Teams',
        geographicMarket,
        businessModel,
        budgetTier,
        preferredTechStack:
          preferredTechStack.trim() || 'React, TypeScript, Python FastAPI, PostgreSQL',
        autoRunAll,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create startup project.');
    }
  };

  const applyExample = (ex: (typeof STARTER_EXAMPLES)[number]) => {
    setTitle(ex.title);
    setRawIdea(ex.idea);
    setTargetIndustry(ex.industry);
    setTargetAudience(ex.audience);
    setGeographicMarket(ex.geo);
    setBusinessModel(ex.model);
    setBudgetTier(ex.budget);
    setPreferredTechStack(ex.stack);
    setFormError(null);
  };

  return (
    <div className="space-y-4">
      {/* Main Unified Intake Panel */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="h-[3px] w-full indian-accent-strip" />

        <div className="px-5 py-4 border-b border-stone-200 hero-indian-surface">
          <p className="text-xs font-mono text-pink-700 font-semibold">
            Venture Intake Studio · Launches 8-Agent Parallel LangGraph Workflow
          </p>
          <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
            Create Startup Intelligence Project
          </h1>
          <p className="mt-1 text-sm text-stone-600 max-w-3xl">
            Provide your startup concept and constraints. All 8 specialized agents—market research,
            competitor analysis, feasibility, MVP architecture, blueprint, pitch deck, and VC
            feedback—will tailor every output to your brief.
          </p>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="startup-title"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Startup Name
              </label>
              <input
                id="startup-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., ClinicFlow AI (or leave blank to auto-name)"
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              />
            </div>

            <div>
              <label
                htmlFor="startup-industry"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Industry
              </label>
              <select
                id="startup-industry"
                value={targetIndustry}
                onChange={(e) => setTargetIndustry(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              >
                {INDUSTRIES.map((ind) => (
                  <option key={ind} value={ind}>
                    {ind}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="startup-raw-idea"
              className="block text-xs font-semibold text-stone-800 mb-1"
            >
              Startup Idea
            </label>
            <textarea
              id="startup-raw-idea"
              rows={3}
              value={rawIdea}
              onChange={(e) => setRawIdea(e.target.value)}
              placeholder="Describe the core problem you are solving, how your product works, and why existing solutions fall short..."
              className="w-full px-3.5 py-2.5 text-sm text-stone-900 bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600 leading-relaxed"
            />
            <div className="mt-1 flex items-center justify-between text-xs text-stone-500">
              <span>
                Specific workflow details produce sharper live web research and competitor matrices.
              </span>
              <span className="font-mono tabular-nums">{rawIdea.length} / 4000</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <label
                htmlFor="startup-audience"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Target Audience
              </label>
              <input
                id="startup-audience"
                type="text"
                value={targetAudience}
                onChange={(e) => setTargetAudience(e.target.value)}
                placeholder="e.g., Operations leaders at 50–500 employee clinics"
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              />
            </div>

            <div>
              <label
                htmlFor="startup-geo"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Geographic Market
              </label>
              <select
                id="startup-geo"
                value={geographicMarket}
                onChange={(e) => setGeographicMarket(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              >
                {GEOGRAPHIC_MARKETS.map((geo) => (
                  <option key={geo} value={geo}>
                    {geo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="startup-model"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Business Model
              </label>
              <select
                id="startup-model"
                value={businessModel}
                onChange={(e) => setBusinessModel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              >
                {BUSINESS_MODELS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="startup-budget"
                className="block text-xs font-semibold text-stone-800 mb-1"
              >
                Available Budget
              </label>
              <select
                id="startup-budget"
                value={budgetTier}
                onChange={(e) => setBudgetTier(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              >
                {BUDGET_TIERS.map((tier) => (
                  <option key={tier} value={tier}>
                    {tier}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="startup-stack"
              className="block text-xs font-semibold text-stone-800 mb-1"
            >
              Preferred Tech Stack
            </label>
            <input
              id="startup-stack"
              type="text"
              value={preferredTechStack}
              onChange={(e) => setPreferredTechStack(e.target.value)}
              placeholder="e.g., React, FastAPI, PostgreSQL"
              className="w-full px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
            />
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit(true)}
              className="btn-primary-gradient inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white rounded-lg disabled:opacity-50 whitespace-nowrap"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Launching 8-Agent Workflow...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Create &amp; Run All 8 Agents
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-amber-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              Save Project &amp; Run Stage-by-Stage
              <ArrowRight className="w-4 h-4 text-pink-700" />
            </button>
          </div>
        </div>
      </div>

      {/* Unified Starter Brief Strip (Zero Separate Floating Boxes) */}
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-stone-200 bg-[#FAF9F5] flex items-center gap-2 text-xs font-semibold text-stone-700">
          <BookOpen className="w-4 h-4 text-amber-700" />
          <span>Load a sample venture brief to test the full 8-agent pipeline</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
          {STARTER_EXAMPLES.map((ex) => (
            <button
              key={ex.title}
              type="button"
              onClick={() => applyExample(ex)}
              className="p-4 text-left hover:bg-[#FAF9F5] transition-colors flex flex-col justify-between gap-2.5"
            >
              <div>
                <div className={`text-[11px] font-mono font-semibold ${ex.accent}`}>
                  {ex.industry} · {ex.budget}
                </div>
                <div className="mt-1 text-sm font-bold text-stone-900">{ex.title}</div>
                <p className="mt-1 text-xs text-stone-600 line-clamp-2 leading-relaxed">
                  {ex.idea}
                </p>
              </div>
              <div className="text-xs font-semibold text-pink-700">Fill intake form →</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
