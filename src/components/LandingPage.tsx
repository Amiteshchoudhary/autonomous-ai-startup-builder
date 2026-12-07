import {
  ArrowRight,
  Check,
  ChevronRight,
  GitFork,
  Layers,
  Play,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { AgentKey, NavSection } from '../../shared/types';
import { AGENT_METADATA, AGENT_PIPELINE_ORDER } from '../../shared/types';
import testimonialElenaImg from '../assets/images/testimonial_founder_elena_1796543712709.jpg';
import testimonialMarcusImg from '../assets/images/testimonial_cto_marcus_1796543716736.jpg';
import testimonialPriyaImg from '../assets/images/testimonial_vc_priya_1796543715133.jpg';
import { BrandLogo } from './BrandLogo';
import {
  AGENT_VISUAL_THEMES,
  AnimatedCounter,
  NeuralNetworkCanvas,
} from './MotionPrimitives';

interface LandingPageProps {
  existingProjectsCount: number;
  onStartBuilding: () => void;
  onOpenWorkspace: (section?: NavSection) => void;
}

const BENEFITS_MARQUEE = [
  'Parallel Live Market & Competitor Research',
  '13-Section Interactive MVP Blueprint & Database Schema',
  '12-Month Modeled Cashflow, OpEx & Break-Even Charts',
  'Editable 12-Slide Investor Pitch Deck Studio (PPTX & PDF)',
  'VC Partner Critique with Versioned Side-by-Side Diffs',
  'Transparent Verified Sources vs. Modeled Assumptions Ledger',
  'Dependency-Aware LangGraph Orchestration with Live SSE Stream',
  'Persistent SQLite Multi-Version Venture Workspace',
];

const TESTIMONIALS = [
  {
    name: 'Elena Rostova',
    role: 'Co-Founder & CEO',
    org: 'MedBridge Clinical Ops',
    avatar: testimonialElenaImg,
    outcome: 'Cut pre-seed validation from 6 weeks to 1 afternoon',
    quote:
      'We entered a rough three-sentence clinical workflow idea and walked out with cited competitor gaps, a realistic OpEx breakdown, and a 12-slide deck we refined twice before pitching our first angel syndicate.',
  },
  {
    name: 'Marcus Lindqvist',
    role: 'Founding CTO',
    org: 'LedgerGuard Cloud',
    avatar: testimonialMarcusImg,
    outcome: 'Aligned engineering & product on a 10-week MVP spec',
    quote:
      'Instead of vague slide bullets, the MVP Architecture and Blueprint agents mapped our API contracts, PostgreSQL tables, testing strategy, and weekly milestones so our engineers started building on day one.',
  },
  {
    name: 'Priya Subramanian',
    role: 'Principal Partner',
    org: 'Meridian Seed Ventures',
    avatar: testimonialPriyaImg,
    outcome: 'Evaluates 3x more founder concepts with clear evidence',
    quote:
      'What stands out is intellectual honesty. Every feasibility number is separated into verified web sources versus AI modeling assumptions, and the Investor Feedback loop forces founders to answer hard questions early.',
  },
];

const PRICING_TIERS = [
  {
    audience: 'For Solo Founders',
    name: 'Starter',
    monthly: 0,
    annual: 0,
    summary: 'Validate raw ideas end-to-end with all 8 AI agents.',
    highlight: false,
    limits: [
      'Up to 3 active startup workspaces',
      'Full 8-agent LangGraph parallel pipeline',
      '13-section interactive MVP Blueprint',
      'PDF & JSON dossier exports',
    ],
    cta: 'Start Free Workspace',
  },
  {
    audience: 'For Seed Teams',
    name: 'Pro Studio',
    monthly: 49,
    annual: 39,
    summary: 'Unlimited venture iterations, editable decks, and deep research.',
    highlight: true,
    limits: [
      'Unlimited startup projects & SQLite version forks',
      'Priority parallel live web & competitor matrices',
      'Editable Pitch Deck Studio with PPTX & PDF exports',
      'Side-by-side VC revision diffing & stage steering',
    ],
    cta: 'Start Building Your Startup',
  },
  {
    audience: 'For Venture Studios',
    name: 'Enterprise',
    monthly: 189,
    annual: 149,
    summary: 'Multi-venture evaluation infrastructure for incubators and funds.',
    highlight: false,
    limits: [
      'Dedicated high-quota Gemini & web search throughput',
      'Custom FastAPI & LangGraph pipeline integration',
      'Batch founder intake & portfolio benchmarking',
      'Priority onboarding & architecture review',
    ],
    cta: 'Launch Venture Workspace',
  },
];

export function LandingPage({
  existingProjectsCount,
  onStartBuilding,
  onOpenWorkspace,
}: LandingPageProps) {
  const [selectedAgent, setSelectedAgent] = useState<AgentKey>('market_research');
  const [annualBilling, setAnnualBilling] = useState(true);

  const activeMeta = AGENT_METADATA[selectedAgent];
  const activeTheme = AGENT_VISUAL_THEMES[selectedAgent];
  const ActiveIcon = activeTheme.icon;

  return (
    <div className="min-h-screen landing-indian-bg text-stone-900 overflow-x-clip">
      <div className="h-[3px] w-full indian-accent-strip" />

      {/* =====================================================================
          STRICT 3-ZONE TOP BAR CONTRACT (Brand · 4 Single-Line Links · 1 CTA)
         ===================================================================== */}
      <header className="sticky top-0 z-40 glass-header border-b border-stone-200">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-15 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-600 rounded-lg"
          >
            <BrandLogo size="md" />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <a
              href="#capabilities"
              className="hover:text-pink-700 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#agents"
              className="hover:text-pink-700 transition-colors whitespace-nowrap shrink-0"
            >
              8 Agents
            </a>
            <a
              href="#testimonials"
              className="hover:text-pink-700 transition-colors whitespace-nowrap shrink-0"
            >
              Customers
            </a>
            <a
              href="#pricing"
              className="hover:text-pink-700 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onOpenWorkspace('dashboard')}
            className="btn-primary-gradient px-4 py-2 text-xs sm:text-sm font-semibold text-white rounded-lg whitespace-nowrap shrink-0"
          >
            {existingProjectsCount > 0 ? 'Open Workspace' : 'Start Building'}
          </button>
        </div>
      </header>

      {/* =====================================================================
          HERO SECTION — TIGHT, AIRY INDIAN EDITORIAL STUDIO LAYOUT
         ===================================================================== */}
      <section
        id="top"
        className="relative indian-jali-bg border-b border-stone-200 overflow-hidden"
      >
        <NeuralNetworkCanvas className="opacity-65" />

        <div className="relative z-10 max-w-[1320px] mx-auto px-4 sm:px-6 py-10 sm:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Left Copy & CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6 space-y-5"
            >
              <div className="text-xs font-mono text-pink-700 font-semibold">
                Autonomous Multi-Agent Startup Platform · Gemini + LangGraph + Live Web Search
              </div>

              <h1
                className="font-bold tracking-tight text-stone-900 leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.5rem)' }}
              >
                Turn Your Startup Idea Into a{' '}
                <span className="gradient-text-indian">Fundable Business.</span>
              </h1>

              <p className="text-base text-stone-600 leading-relaxed max-w-xl">
                Your AI-powered startup intelligence platform. Research markets, discover
                competitors, validate ideas, and build your MVP with intelligent AI agents.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onStartBuilding}
                  className="btn-primary-gradient inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white rounded-lg whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Start Building Your Startup
                </button>

                <a
                  href="#capabilities"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-amber-50 transition-colors whitespace-nowrap"
                >
                  Explore AI Capabilities
                  <ArrowRight className="w-4 h-4 text-pink-700" />
                </a>
              </div>
            </motion.div>

            {/* Right: Compact Interactive 8-Agent Flow Preview */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.36, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-6"
            >
              <div className="premium-card rounded-2xl overflow-hidden">
                <div className="h-[3px] w-full indian-accent-strip" />
                <div className="px-4 py-3 border-b border-amber-200/50 bg-[#FDFBF5] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-stone-700 font-semibold">
                    <GitFork className="w-3.5 h-3.5 text-pink-700" />
                    Interactive 8-Agent LangGraph Topology
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace('dashboard')}
                    className="text-xs font-semibold text-pink-700 hover:text-pink-900 inline-flex items-center gap-0.5 whitespace-nowrap"
                  >
                    Open Live Workspace
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Light-Surface Animated SVG Graph */}
                <div className="px-4 py-3 border-b border-stone-200 bg-white">
                  <svg
                    viewBox="0 0 640 156"
                    className="w-full h-36"
                    aria-label="Interactive 8-agent workflow diagram"
                  >
                    <defs>
                      <linearGradient id="landingIndianLine" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#EAB308" />
                        <stop offset="50%" stopColor="#DB2777" />
                        <stop offset="100%" stopColor="#16A34A" />
                      </linearGradient>
                    </defs>

                    <path
                      d="M 48 78 C 96 78, 108 34, 168 34 C 228 34, 240 78, 286 78 L 592 78"
                      fill="none"
                      stroke="url(#landingIndianLine)"
                      strokeWidth="2.2"
                      className="animate-energy-line"
                    />
                    <path
                      d="M 48 78 C 96 78, 108 122, 168 122 C 228 122, 240 78, 286 78"
                      fill="none"
                      stroke="url(#landingIndianLine)"
                      strokeWidth="2.2"
                      className="animate-energy-line"
                    />

                    {[
                      { key: 'idea_expansion' as AgentKey, x: 48, y: 78, short: '01 Idea' },
                      { key: 'market_research' as AgentKey, x: 168, y: 34, short: '02 Market' },
                      { key: 'competitor_analysis' as AgentKey, x: 168, y: 122, short: '03 Rivals' },
                      { key: 'feasibility_analysis' as AgentKey, x: 286, y: 78, short: '04 Viability' },
                      { key: 'mvp_architecture' as AgentKey, x: 364, y: 78, short: '05 Arch' },
                      { key: 'mvp_prototyping' as AgentKey, x: 440, y: 78, short: '06 MVP' },
                      { key: 'pitch_deck' as AgentKey, x: 516, y: 78, short: '07 Deck' },
                      { key: 'investor_feedback' as AgentKey, x: 592, y: 78, short: '08 VC' },
                    ].map((n) => {
                      const theme = AGENT_VISUAL_THEMES[n.key];
                      const active = selectedAgent === n.key;
                      return (
                        <g
                          key={n.key}
                          onClick={() => setSelectedAgent(n.key)}
                          className="cursor-pointer"
                        >
                          {active && (
                            <circle cx={n.x} cy={n.y} r="19" fill={theme.hexPrimary} opacity="0.2" />
                          )}
                          <circle
                            cx={n.x}
                            cy={n.y}
                            r={active ? 12 : 9.5}
                            fill={active ? theme.hexPrimary : '#FFFFFF'}
                            stroke={theme.hexPrimary}
                            strokeWidth="2.2"
                          />
                          <text
                            x={n.x}
                            y={n.y === 34 ? 14 : n.y === 122 ? 149 : 110}
                            textAnchor="middle"
                            fill={active ? '#1C1917' : '#57534E'}
                            fontSize="10.5"
                            fontWeight={active ? '700' : '500'}
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {n.short}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Selected Agent Inspector Footer */}
                <div className="p-4 bg-[#FAF9F5] flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${activeTheme.iconBg} ${activeTheme.iconColor}`}
                    >
                      <ActiveIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-stone-500">
                        Agent 0{activeMeta.index} · {activeMeta.toolsUsed.join(' / ')}
                      </div>
                      <div className="text-sm font-bold text-stone-900">{activeMeta.name}</div>
                      <p className="mt-0.5 text-xs text-stone-600 leading-relaxed">
                        {activeMeta.description}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenWorkspace(activeMeta.navSection)}
                    className="px-3 py-1.5 text-xs font-semibold text-pink-800 bg-pink-50 border border-pink-200 rounded-lg hover:bg-pink-100 whitespace-nowrap shrink-0"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          UNIFIED 4-COLUMN METRICS BAR (ZERO FLOATING BOXES)
         ===================================================================== */}
      <section className="bg-white border-b border-stone-200">
        <div className="max-w-[1320px] mx-auto grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
          {[
            {
              value: 8,
              suffix: ' Agents',
              label: 'Autonomous LangGraph specialists',
              color: 'text-pink-700',
            },
            {
              value: 13,
              suffix: ' Sections',
              label: 'Interactive engineering MVP blueprint',
              color: 'text-green-700',
            },
            {
              value: 12,
              suffix: ' Slides',
              label: 'Editable investor deck (PPTX & PDF)',
              color: 'text-amber-700',
            },
            {
              value: 100,
              suffix: '% Cited',
              label: 'Verified sources vs. estimates ledger',
              color: 'text-stone-900',
            },
          ].map((stat) => (
            <div key={stat.label} className="px-6 py-4">
              <div className={`text-2xl font-bold font-mono ${stat.color}`}>
                <AnimatedCounter value={stat.value} suffix={stat.suffix} />
              </div>
              <div className="mt-0.5 text-xs text-stone-600">{stat.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          SCROLLING BENEFITS STRIP
         ===================================================================== */}
      <div className="border-b border-stone-200 bg-amber-50/70 py-3 overflow-hidden">
        <div className="animate-marquee flex items-center gap-8">
          {[...BENEFITS_MARQUEE, ...BENEFITS_MARQUEE].map((text, idx) => (
            <div
              key={`${text}-${idx}`}
              className="flex items-center gap-3 text-xs font-medium text-stone-700 whitespace-nowrap"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-pink-600 shrink-0" />
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          CORE CAPABILITIES — UNIFIED HAIRLINE-DIVIDED BENTO (ZERO NESTED BOXES)
         ===================================================================== */}
      <section id="capabilities" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-mono text-pink-700 font-semibold">01. Core Capabilities</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
              Built for founders who demand evidence, not generic chat
            </h2>
          </div>
          <p className="text-sm text-stone-600 max-w-md">
            Every stage connects live web search, structured engineering modeling, and persistent
            SQLite versioning.
          </p>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
          <div className="lg:col-span-7 p-6 bg-gradient-to-br from-white via-white to-green-50/50 flex flex-col justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-green-700 font-semibold">
                Parallel Market &amp; Competitor Intelligence
              </div>
              <h3 className="mt-1.5 text-lg font-bold text-stone-900">
                Real-time web research with verified source URLs and retrieval dates
              </h3>
              <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">
                Agents 02 and 03 run simultaneously—mapping real industry trends, customer pain
                points, competitor pricing tiers, and feature comparison matrices with clickable
                citations.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() => onOpenWorkspace('market_research')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-green-800 hover:text-green-950"
              >
                Explore Market Research Studio
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 divide-y divide-stone-200">
            <div className="p-5 bg-gradient-to-br from-white to-pink-50/50">
              <div className="text-xs font-mono text-pink-700 font-semibold">
                Pitch Deck Studio
              </div>
              <h3 className="mt-1 text-base font-bold text-stone-900">
                12-Slide Editable Deck with PPTX &amp; PDF Export
              </h3>
              <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                Edit titles, bullet points, metrics, and speaker notes live, switch themes, and
                export investor-ready slides in one click.
              </p>
              <button
                type="button"
                onClick={() => onOpenWorkspace('pitch_deck')}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-pink-700 hover:text-pink-900"
              >
                Open Pitch Deck Studio
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="p-5 bg-gradient-to-br from-white to-amber-50/60">
              <div className="text-xs font-mono text-amber-800 font-semibold">
                13-Part Engineering MVP Blueprint
              </div>
              <h3 className="mt-1 text-base font-bold text-stone-900">
                Architecture, Database Schemas, API Contracts &amp; Timeline
              </h3>
              <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                Explore interactive system layers, table columns, color-coded REST endpoints,
                week-by-week sprints, and QA plans.
              </p>
              <button
                type="button"
                onClick={() => onOpenWorkspace('mvp_prototyping')}
                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:text-amber-950"
              >
                Inspect MVP Blueprint
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          8-AGENT ARCHITECTURE DIRECTORY (CLEAN HAIRLINE TABLE GRID)
         ===================================================================== */}
      <section id="agents" className="bg-[#FAF9F5] border-y border-stone-200 py-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-mono text-green-700 font-semibold">
                02. Multi-Agent Pipeline
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                Eight specialized agents working in concert
              </h2>
            </div>
            <button
              type="button"
              onClick={onStartBuilding}
              className="btn-primary-gradient inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg whitespace-nowrap self-start md:self-auto"
            >
              <Layers className="w-3.5 h-3.5" />
              Launch Pipeline on Your Idea
            </button>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
            {AGENT_PIPELINE_ORDER.map((key, idx) => {
              const meta = AGENT_METADATA[key];
              const theme = AGENT_VISUAL_THEMES[key];
              const Icon = theme.icon;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onOpenWorkspace(meta.navSection)}
                  className={`p-4 text-left hover:bg-[#FAF9F5] transition-colors flex flex-col justify-between gap-3 ${
                    idx >= 4 ? 'border-t border-stone-200' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center ${theme.iconBg} ${theme.iconColor}`}
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="text-[11px] font-mono text-stone-400">
                        0{meta.index}
                      </span>
                    </div>
                    <h3 className="mt-2.5 text-sm font-bold text-stone-900">{meta.shortName}</h3>
                    <p className="mt-1 text-xs text-stone-600 leading-relaxed line-clamp-2">
                      {meta.description}
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-pink-700 font-semibold">
                    Open module →
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          ATTRIBUTABLE CUSTOMER TESTIMONIALS (UNIFIED HAIRLINE STRIP)
         ===================================================================== */}
      <section id="testimonials" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
        <div className="mb-6">
          <p className="text-xs font-mono text-amber-700 font-semibold">03. Proven Outcomes</p>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
            Trusted by founders, founding CTOs, and early-stage investors
          </h2>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
          {TESTIMONIALS.map((t) => (
            <div key={t.name} className="p-6 flex flex-col justify-between gap-4">
              <div>
                <div className="text-xs font-mono text-green-700 font-semibold">{t.outcome}</div>
                <p className="mt-2.5 text-sm text-stone-700 leading-relaxed">
                  &ldquo;{t.quote}&rdquo;
                </p>
              </div>
              <div className="pt-3 border-t border-stone-100 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full overflow-hidden border border-stone-200 bg-amber-50 shrink-0">
                  <img
                    src={t.avatar}
                    alt={`${t.name}, ${t.role} at ${t.org}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-stone-900 truncate">{t.name}</div>
                  <div className="text-xs text-stone-500 truncate">
                    {t.role} · {t.org}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          PRICING SECTION (CLEAN HAIRLINE TABLE)
         ===================================================================== */}
      <section id="pricing" className="bg-[#FAF9F5] border-y border-stone-200 py-12">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs font-mono text-pink-700 font-semibold">04. Transparent Plans</p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-stone-900 tracking-tight">
                Scale from first validation to venture studio portfolio
              </h2>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white border border-stone-200 self-start">
              <button
                type="button"
                onClick={() => setAnnualBilling(false)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  !annualBilling
                    ? 'bg-pink-700 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setAnnualBilling(true)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  annualBilling
                    ? 'bg-pink-700 text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
            {PRICING_TIERS.map((tier) => {
              const price = annualBilling ? tier.annual : tier.monthly;
              return (
                <div
                  key={tier.name}
                  className={`p-6 flex flex-col justify-between gap-5 ${
                    tier.highlight ? 'bg-pink-50/35' : 'bg-white'
                  }`}
                >
                  <div>
                    <div className="text-xs font-mono text-stone-500">
                      {tier.audience}
                      {tier.highlight && (
                        <span className="ml-2 text-pink-700 font-semibold">· Most Popular</span>
                      )}
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-stone-900">{tier.name}</h3>
                    <p className="mt-1 text-xs text-stone-600">{tier.summary}</p>

                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-bold font-mono tabular-nums text-stone-900">
                        ${price}
                      </span>
                      <span className="text-xs text-stone-500">
                        {price === 0 ? 'forever free' : '/ month'}
                      </span>
                    </div>

                    <ul className="mt-4 space-y-2 text-xs text-stone-700">
                      {tier.limits.map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={onStartBuilding}
                    className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-all whitespace-nowrap ${
                      tier.highlight
                        ? 'btn-primary-gradient text-white'
                        : 'bg-white text-stone-900 border border-stone-300 hover:bg-amber-50'
                    }`}
                  >
                    {tier.cta}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          EXECUTIVE CTA + QUIET FOOTER
         ===================================================================== */}
      <footer className="bg-white">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
          <div className="hero-indian-surface border border-stone-200 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-stone-900">
                Ready to validate your next venture with live evidence?
              </h2>
              <p className="mt-1 text-sm text-stone-600 max-w-xl">
                Launch all 8 autonomous AI agents on your startup concept and generate a complete
                research dossier, MVP blueprint, and investor pitch deck.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartBuilding}
              className="btn-primary-gradient inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white rounded-lg whitespace-nowrap shrink-0 self-start md:self-auto"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Building Your Startup
            </button>
          </div>

          <div className="mt-8 pt-5 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500">
            <BrandLogo size="sm" />
            <div className="flex items-center gap-5">
              <button
                type="button"
                onClick={() => onOpenWorkspace('dashboard')}
                className="hover:text-pink-700 transition-colors"
              >
                Dashboard
              </button>
              <button
                type="button"
                onClick={onStartBuilding}
                className="hover:text-pink-700 transition-colors"
              >
                Create Startup
              </button>
              <button
                type="button"
                onClick={() => onOpenWorkspace('saved_projects')}
                className="hover:text-pink-700 transition-colors"
              >
                Saved Projects
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
