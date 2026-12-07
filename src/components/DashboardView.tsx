import {
  Activity,
  CheckCircle2,
  Clock,
  Code2,
  CreditCard,
  FileJson,
  FileText,
  Layers,
  Play,
  Plus,
  Rocket,
  Square,
  XCircle,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  AgentKey,
  AuthUser,
  IntegrationStatus,
  NavSection,
  ProjectVersion,
  StartupProjectDetail,
} from '../../shared/types';
import { AGENT_METADATA, AGENT_PIPELINE_ORDER } from '../../shared/types';
import ventureWorkspaceCoverImg from '../assets/images/venture_workspace_cover_1796483614232.jpg';
import { exportFullStartupJson, exportFullStartupReportPdf } from '../lib/exports';
import { AGENT_VISUAL_THEMES, AnimatedCounter } from './MotionPrimitives';
import { WorkflowVisualizer } from './WorkflowVisualizer';

interface DashboardViewProps {
  project: StartupProjectDetail | null;
  activeVersion: ProjectVersion | null;
  health: IntegrationStatus | null;
  currentUser?: AuthUser | null;
  runningAgents: AgentKey[];
  isPipelineRunning: boolean;
  errorAgents: Partial<Record<AgentKey, string>>;
  discoveries: Partial<Record<AgentKey, string>>;
  onNavigate: (section: NavSection) => void;
  onRunAllAgents: () => void;
  onStopWorkflow: () => void;
  onRunSingleAgent: (key: AgentKey) => void;
  onRequireAuth?: (reason?: string) => void;
}

export function DashboardView({
  project,
  activeVersion,
  health,
  currentUser,
  runningAgents,
  isPipelineRunning,
  errorAgents,
  discoveries,
  onNavigate,
  onRunAllAgents,
  onStopWorkflow,
  onRunSingleAgent,
  onRequireAuth,
}: DashboardViewProps) {
  const latencyChartData = useMemo(() => {
    if (!project) return [];
    const latestByAgent = new Map<AgentKey, number>();
    for (const log of project.logs) {
      if (log.status === 'completed' && log.durationMs && !latestByAgent.has(log.agentKey)) {
        latestByAgent.set(log.agentKey, Number((log.durationMs / 1000).toFixed(1)));
      }
    }
    return AGENT_PIPELINE_ORDER.map((key) => ({
      agentKey: key,
      name: `0${AGENT_METADATA[key].index} ${AGENT_METADATA[key].shortName.split(' ')[0]}`,
      fullName: AGENT_METADATA[key].shortName,
      seconds: latestByAgent.get(key) ?? 0,
      color: AGENT_VISUAL_THEMES[key].hexPrimary,
    }));
  }, [project]);

  const hasMeasuredLatencies = latencyChartData.some((d) => d.seconds > 0);

  if (!project || !activeVersion) {
    return (
      <div className="space-y-4">
        <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
          <div className="h-[3px] w-full indian-accent-strip" />
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-8 p-6 sm:p-7 flex flex-col justify-between hero-indian-surface">
              <div>
                <p className="text-xs font-mono text-pink-700 font-semibold">
                  Autonomous Startup Intelligence · LangGraph + Gemini + Live Web Research
                </p>
                <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
                  Turn raw ideas into validated, investor-ready startups
                </h1>
                <p className="mt-2.5 text-sm text-stone-600 leading-relaxed max-w-2xl">
                  Launch 8 specialized AI agents that expand your concept, run parallel real-time
                  market and competitor research, model technical and financial feasibility,
                  architect your MVP, produce a 13-part implementation blueprint, and compile an
                  editable investor pitch deck.
                </p>
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('create')}
                  className="btn-primary-gradient inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Start Building Your Startup
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('saved_projects')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-amber-50 transition-colors whitespace-nowrap"
                >
                  Open Saved Projects
                </button>
              </div>
            </div>

            <div className="lg:col-span-4 relative min-h-[200px] bg-amber-50">
              <img
                src={ventureWorkspaceCoverImg}
                alt="Architectural prism symbolizing multi-agent venture intelligence"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Single Unified 4-Column Capabilities Strip */}
        <div className="bg-white border border-stone-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
          {[
            {
              step: '01',
              title: 'Parallel Live Research',
              desc: 'Market Research and Competitor Analysis execute simultaneously with cited web URLs.',
              accent: 'text-amber-700',
            },
            {
              step: '02',
              title: 'Transparent Feasibility',
              desc: 'Separates verified web facts from AI-modeled financial assumptions and cashflow charts.',
              accent: 'text-green-700',
            },
            {
              step: '03',
              title: 'Interactive MVP Blueprint',
              desc: 'Delivers layered topology diagrams, database schemas, API contracts, and timelines.',
              accent: 'text-pink-700',
            },
            {
              step: '04',
              title: 'Pitch Studio & VC Critique',
              desc: 'Generates an editable 12-slide presentation (PPTX/PDF) with versioned VC revisions.',
              accent: 'text-green-800',
            },
          ].map((item) => (
            <div key={item.step} className="p-4">
              <div className={`text-xs font-mono font-bold ${item.accent}`}>{item.step}</div>
              <h3 className="mt-1 text-sm font-bold text-stone-900">{item.title}</h3>
              <p className="mt-1 text-xs text-stone-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const snap = activeVersion.state;
  const completedCount = AGENT_PIPELINE_ORDER.filter((k) => {
    const val = snap[k];
    if (!val) return false;
    if (k === 'mvp_prototyping' && !(val as { productOverview?: unknown }).productOverview) {
      return false;
    }
    return true;
  }).length;

  const verifiedSourceCount =
    (snap.market_research?.verifiedSources.length ?? 0) +
    (snap.competitor_analysis?.verifiedSources.length ?? 0);
  const competitorsMapped = snap.competitor_analysis?.competitors.length ?? 0;
  const completionPct = Math.round((completedCount / 8) * 100);

  return (
    <div className="space-y-4">
      {/* =====================================================================
          EXECUTIVE VENTURE HEADER (LUXURY WHITE + INDIAN SILK & LOTUS ARCH)
         ===================================================================== */}
      <section className="premium-card rounded-2xl overflow-hidden relative">
        <div className="h-[3.5px] w-full indian-accent-strip" />
        <div className="p-5 sm:p-6 hero-indian-surface indian-jali-bg relative overflow-hidden">
          {/* Ultra-subtle Architectural Indian Arch Corner Ornament (Decorative 7% Ink) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 220 220"
            className="pointer-events-none select-none hidden xl:block absolute -right-6 -top-6 w-52 h-52 opacity-[0.075]"
          >
            <path
              d="M110 14 C138 42 186 58 196 108 C202 152 166 196 110 206 C54 196 18 152 24 108 C34 58 82 42 110 14 Z"
              fill="none"
              stroke="#BE185D"
              strokeWidth="2.5"
            />
            <path
              d="M110 38 C130 58 164 70 172 108 C176 140 150 172 110 180 C70 172 44 140 48 108 C56 70 90 58 110 38 Z"
              fill="none"
              stroke="#CA8A04"
              strokeWidth="2"
            />
            <circle cx="110" cy="108" r="28" fill="none" stroke="#15803D" strokeWidth="1.8" />
          </svg>

          <div className="relative z-10 flex flex-col xl:flex-row xl:items-start justify-between gap-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-stone-500">
                <span className="text-pink-800 bg-pink-50 border border-pink-200 px-2.5 py-0.5 rounded-md font-bold">
                  Version v{activeVersion.versionNumber}
                </span>
                <span className="bg-amber-50 border border-amber-200/80 text-amber-900 px-2.5 py-0.5 rounded-md font-semibold">
                  {project.targetIndustry}
                </span>
                <span className="bg-green-50 border border-green-200/80 text-green-900 px-2.5 py-0.5 rounded-md font-medium">
                  {project.geographicMarket}
                </span>
                <span className="text-stone-600 font-medium">{project.businessModel}</span>
              </div>

              <h1 className="mt-2.5 font-editorial text-2xl sm:text-[32px] font-bold tracking-tight text-stone-900 leading-tight">
                {snap.idea_expansion?.startupName || project.title}
              </h1>

              <p className="mt-2 text-sm text-stone-700 leading-relaxed max-w-4xl">
                {snap.idea_expansion?.executiveSummary || project.rawIdea}
              </p>

              <div className="mt-3.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-stone-600">
                <span>
                  <strong className="font-semibold text-stone-900">Audience:</strong>{' '}
                  {project.targetAudience}
                </span>
                <span aria-hidden="true" className="text-amber-500">
                  •
                </span>
                <span>
                  <strong className="font-semibold text-stone-900">Budget:</strong>{' '}
                  {project.budgetTier}
                </span>
                <span aria-hidden="true" className="text-pink-500">
                  •
                </span>
                <span>
                  <strong className="font-semibold text-stone-900">Stack:</strong>{' '}
                  {project.preferredTechStack}
                </span>
              </div>
            </div>

            {/* Right Readiness Ring + Primary Executive Actions */}
            <div className="xl:w-92 shrink-0 rounded-xl bg-white/90 backdrop-blur-xs border border-amber-200/70 p-4 shadow-[0_6px_20px_-10px_rgba(180,83,9,0.16)] flex flex-col justify-between gap-3.5">
              <div className="flex items-center gap-3.5">
                {/* Circular Readiness Ring */}
                <div className="relative w-14 h-14 shrink-0">
                  <svg viewBox="0 0 56 56" className="w-14 h-14 -rotate-90">
                    <defs>
                      <linearGradient id="readinessRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#EAB308" />
                        <stop offset="50%" stopColor="#DB2777" />
                        <stop offset="100%" stopColor="#16A34A" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="28"
                      cy="28"
                      r="23"
                      fill="none"
                      stroke="#EDE9DE"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="28"
                      cy="28"
                      r="23"
                      fill="none"
                      stroke="url(#readinessRingGrad)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={144.5}
                      strokeDashoffset={144.5 - (144.5 * completionPct) / 100}
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center font-mono text-xs font-bold text-stone-900 tabular-nums">
                    {completionPct}%
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[10.5px] font-mono font-semibold uppercase tracking-wider text-stone-500">
                    Investment Readiness
                  </div>
                  <div className="mt-0.5 text-base font-bold text-stone-900 truncate">
                    {snap.investor_feedback?.investmentVerdict ||
                      snap.feasibility_analysis?.overallVerdict ||
                      'Pending Evaluation'}
                  </div>
                  <div className="mt-0.5 text-xs text-stone-500 truncate">
                    {snap.pitch_deck
                      ? `${snap.pitch_deck.slides.length} pitch slides ready for export`
                      : `${completedCount} of 8 intelligence agents complete`}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-stone-200/80">
                {isPipelineRunning ? (
                  <button
                    type="button"
                    onClick={onStopWorkflow}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 rounded-lg hover:bg-rose-800 transition-colors whitespace-nowrap"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    Stop Workflow
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onRunAllAgents}
                    className="flex-1 btn-primary-gradient inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {completedCount === AGENT_PIPELINE_ORDER.length
                      ? 'Re-run All 8 Agents'
                      : completedCount > 0
                        ? 'Continue Agents'
                        : 'Run All 8 Agents'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => exportFullStartupReportPdf(project, activeVersion)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-amber-50 hover:border-amber-300 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-pink-700" />
                  PDF
                </button>

                <button
                  type="button"
                  onClick={() => exportFullStartupJson(project, activeVersion)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-green-50 hover:border-green-300 transition-colors whitespace-nowrap"
                >
                  <FileJson className="w-3.5 h-3.5 text-green-700" />
                  JSON
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================
            UNIFIED 4-COLUMN HORIZONTAL METRIC STRIP
           =================================================================== */}
        <div className="border-t border-amber-200/70 bg-white grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200/90">
          {[
            {
              label: 'Completed Agents',
              num: completedCount,
              suffix: ' / 8',
              sub:
                runningAgents.length > 0
                  ? `${runningAgents.length} actively executing`
                  : `${completionPct}% venture dossier ready`,
              valueColor: 'text-pink-700',
              barColor: 'bg-pink-600',
              tint: 'hover:bg-pink-50/40',
            },
            {
              label: 'Verified Web Sources',
              num: verifiedSourceCount,
              suffix: '',
              sub: 'Live Google search citations',
              valueColor: 'text-green-700',
              barColor: 'bg-green-600',
              tint: 'hover:bg-green-50/40',
            },
            {
              label: 'Competitors Analyzed',
              num: competitorsMapped,
              suffix: '',
              sub: snap.competitor_analysis
                ? `${snap.competitor_analysis.marketGaps.length} market gaps uncovered`
                : 'Run Competitor Analysis',
              valueColor: 'text-amber-700',
              barColor: 'bg-amber-500',
              tint: 'hover:bg-amber-50/40',
            },
            {
              label: 'Saved Versions',
              num: project.versions.length,
              prefix: `v${activeVersion.versionNumber} · `,
              suffix: ' total',
              sub: 'Persisted in SQLite database',
              valueColor: 'text-stone-900',
              barColor: 'bg-stone-700',
              tint: 'hover:bg-stone-50',
            },
          ].map((kpi) => (
            <div key={kpi.label} className={`px-5 py-4 transition-colors relative ${kpi.tint}`}>
              <div className="flex items-center gap-2 text-xs font-semibold text-stone-500">
                <span className={`w-2 h-2 rounded-full ${kpi.barColor}`} />
                {kpi.label}
              </div>
              <div className={`mt-1 text-xl sm:text-2xl font-bold font-mono ${kpi.valueColor}`}>
                <AnimatedCounter
                  value={kpi.num}
                  prefix={kpi.prefix || ''}
                  suffix={kpi.suffix || ''}
                />
              </div>
              <div className="mt-0.5 text-xs text-stone-500 truncate">{kpi.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* =====================================================================
          COMMERCIAL SAAS LAUNCH BRIDGE (PLAN, CREDITS, VIBE STUDIO, LAUNCH)
         ===================================================================== */}
      <section className="bg-white border border-amber-200/80 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          {currentUser ? (
            <>
              <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs">
                <span className="text-stone-500">Plan: </span>
                <strong className="text-stone-900">{currentUser.subscription.planName}</strong>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-pink-50 border border-pink-200 text-xs inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-pink-700" />
                <strong className="font-mono text-pink-900">
                  {currentUser.subscription.creditsRemaining} / {currentUser.subscription.creditsTotal}
                </strong>
                <span className="text-stone-600">AI credits</span>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() =>
                onRequireAuth?.('Create a free founder account to unlock AI Vibe Coding Studio, Billing, and Business Launch Center.')
              }
              className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 hover:bg-amber-100 transition-colors"
            >
              Sign In / Activate Free SaaS Account (25 AI Credits)
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('vibe_studio')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-white btn-primary-gradient"
          >
            <Code2 className="w-3.5 h-3.5" />
            Launch MVP in Vibe Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('launch_center')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-green-50 border border-green-300 text-green-900 hover:bg-green-100 transition-colors"
          >
            <Rocket className="w-3.5 h-3.5 text-green-700" />
            Business Launch Center
          </button>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white border border-stone-300 text-stone-800 hover:bg-amber-50 transition-colors"
          >
            <CreditCard className="w-3.5 h-3.5 text-pink-700" />
            Plans & Billing
          </button>
        </div>
      </section>

      {/* =====================================================================
          UNIFIED 8-AGENT LANGGRAPH PIPELINE WORKSPACE
         ===================================================================== */}
      <WorkflowVisualizer
        snapshot={snap}
        runningAgents={runningAgents}
        errorAgents={errorAgents}
        discoveries={discoveries}
        logs={project.logs}
        onSelectAgent={(key) => onNavigate(AGENT_METADATA[key].navSection)}
        onRunAgent={onRunSingleAgent}
        disabled={isPipelineRunning}
      />

      {/* =====================================================================
          COMPACT 2-COLUMN ANALYTICS & LIVE EXECUTION STREAM
         ===================================================================== */}
      <div className="premium-card rounded-2xl grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200/90 overflow-hidden">
        {/* Left: Real SQLite Agent Execution Timing */}
        <div className="lg:col-span-7 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-pink-700" />
                Agent Execution Timing (Seconds)
              </h2>
              <p className="text-xs text-stone-500">
                Measured server-side latency per completed LangGraph stage.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-green-700 bg-green-50 border border-green-200/80 px-2 py-0.5 rounded font-semibold">
              {hasMeasuredLatencies ? 'SQLite Telemetry' : 'Awaiting Run'}
            </span>
          </div>

          {hasMeasuredLatencies ? (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={latencyChartData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E4" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#57534E' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#78716C' }}
                    tickFormatter={(v) => `${v}s`}
                  />
                  <Tooltip
                    formatter={(val) => [`${val}s`, 'Execution Time']}
                    labelFormatter={(_label, payload) =>
                      payload?.[0]?.payload?.fullName || ''
                    }
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E7E5E4',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="seconds" radius={[5, 5, 0, 0]}>
                    {latencyChartData.map((entry) => (
                      <Cell key={entry.agentKey} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 rounded-xl bg-gradient-to-br from-[#FAF8F2] via-white to-amber-50/40 border border-dashed border-amber-300/80 flex flex-col items-center justify-center p-5 text-center">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <p className="mt-2.5 text-sm font-bold text-stone-800">
                No agent timings recorded yet
              </p>
              <p className="mt-0.5 text-xs text-stone-500 max-w-sm">
                Run any agent or click Run All 8 Agents to capture real LangGraph metrics.
              </p>
            </div>
          )}
        </div>

        {/* Right: Real-Time Execution Stream */}
        <div className="lg:col-span-5 p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-stone-900">Execution Activity Log</h2>
              <p className="text-xs text-stone-500">
                {health ? `${health.geminiModel} · SQLite` : 'Real-time SSE events'}
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-stone-600 bg-stone-100 px-2 py-0.5 rounded">
              {project.logs.length} events
            </span>
          </div>

          {project.logs.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-stone-500 py-8 text-center">
              No execution events yet. Run the pipeline to stream live progress here.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 max-h-52 overflow-y-auto thin-scrollbar pr-1">
              {project.logs.slice(0, 20).map((log) => (
                <div
                  key={log.id}
                  className="py-2 flex items-start justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {log.status === 'completed' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                    ) : log.status === 'error' ? (
                      <XCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-[11px] font-mono text-stone-500">
                        {AGENT_METADATA[log.agentKey]?.shortName || log.agentKey} · v{log.versionNumber}
                      </div>
                      <p className="text-stone-800 break-words leading-snug">{log.message}</p>
                    </div>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-stone-400 whitespace-nowrap shrink-0">
                    {log.durationMs != null
                      ? `${(log.durationMs / 1000).toFixed(1)}s`
                      : log.status === 'running'
                        ? 'active'
                        : '—'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
