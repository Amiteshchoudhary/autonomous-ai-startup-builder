import { Info } from 'lucide-react';
import { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FeasibilityAnalysisOutput } from '../../shared/types';
import { AnimatedCounter } from './MotionPrimitives';
import { StageEmptyState, StageHeader } from './StageHeader';

interface FeasibilityReportViewProps {
  data?: FeasibilityAnalysisOutput;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

const OPEX_COLORS = ['#DB2777', '#EAB308', '#16A34A', '#F43F5E', '#CA8A04', '#22C55E'];

export function FeasibilityReportView({
  data,
  isRunning,
  error,
  onRun,
}: FeasibilityReportViewProps) {
  const [activeTab, setActiveTab] = useState<'financial' | 'technical' | 'business' | 'ledger'>(
    'financial',
  );

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="feasibility_analysis"
        generatedAt={data?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
      />

      {!data ? (
        <StageEmptyState
          agentKey="feasibility_analysis"
          isRunning={isRunning}
          onRun={() => onRun()}
        />
      ) : (
        <div className="space-y-4">
          {/* Methodology Transparency Strip */}
          <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950">
            <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm">
              <span className="font-semibold">
                Verified Facts vs. AI-Generated Estimates Disclosure:{' '}
              </span>
              <span className="opacity-90">{data.methodologyDisclaimer}</span>
            </div>
          </div>

          {/* Unified 4-Column Executive KPI Strip + Assessment + Tabs */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="indian-accent-strip" />
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-stone-200 border-b border-stone-200">
              <div className="p-4">
                <div className="text-xs text-stone-500">Overall Verdict</div>
                <div className="mt-1 text-base sm:text-lg font-bold text-green-700">
                  {data.overallVerdict}
                </div>
                <div className="mt-0.5 text-xs text-stone-500">
                  Tech: {data.technical.rating} · Biz: {data.business.rating}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-stone-500">Est. MVP Build Cost (AI Est.)</div>
                <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-pink-700">
                  <AnimatedCounter value={data.financial.estimatedMvpCostUsd} prefix="$" />
                </div>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-stone-500">
                  ~{data.technical.mvpBuildTimeWeeks} weeks engineering
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-stone-500">Est. Monthly OpEx (AI Est.)</div>
                <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-amber-700">
                  <AnimatedCounter
                    value={data.financial.monthlyOpExUsd}
                    prefix="$"
                    suffix="/mo"
                  />
                </div>
                <div className="mt-0.5 text-xs text-stone-500">
                  Financial rating: {data.financial.rating}
                </div>
              </div>

              <div className="p-4">
                <div className="text-xs text-stone-500">Modeled Break-Even (AI Est.)</div>
                <div className="mt-1 text-xl sm:text-2xl font-bold font-mono text-green-700">
                  Month{' '}
                  <AnimatedCounter
                    value={data.financial.breakEvenAssumptions.estimatedBreakEvenMonth}
                  />
                </div>
                <div className="mt-0.5 text-xs font-mono tabular-nums text-stone-500">
                  {data.financial.breakEvenAssumptions.targetPayingCustomers} customers @ $
                  {data.financial.breakEvenAssumptions.estimatedArpuUsd} ARPU
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <h2 className="text-sm font-bold text-stone-900">Executive Assessment</h2>
              <p className="mt-1.5 text-sm text-stone-600 leading-relaxed max-w-5xl">
                {data.executiveAssessment}
              </p>

              {/* Pillar Segmented Control */}
              <div className="mt-4 inline-flex flex-wrap items-center gap-1 p-1 bg-stone-100 border border-stone-200 rounded-lg">
                {(
                  [
                    { id: 'financial', label: 'Financial Feasibility' },
                    { id: 'technical', label: 'Technical Feasibility' },
                    { id: 'business', label: 'Business Feasibility' },
                    { id: 'ledger', label: 'Verified vs. AI Estimate Ledger' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-all whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-pink-700 text-white shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* FINANCIAL TAB */}
          {activeTab === 'financial' && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                <div className="lg:col-span-7 p-4 sm:p-5">
                  <div className="mb-3">
                    <h3 className="text-sm font-bold text-stone-900">
                      12-Month Modeled Revenue vs. Expenses
                    </h3>
                    <p className="text-xs text-stone-500">
                      AI-modeled cashflow curve in USD (illustrative projections, not historical
                      revenue)
                    </p>
                  </div>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={data.financial.monthlyProjections}>
                        <defs>
                          <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#16A34A" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#16A34A" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#DB2777" stopOpacity={0.26} />
                            <stop offset="95%" stopColor="#DB2777" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                        <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#57534E' }} />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#57534E' }}
                          tickFormatter={(v) => `$${(Number(v) / 1000).toFixed(0)}k`}
                        />
                        <Tooltip
                          formatter={(val) => [`$${Number(val).toLocaleString()}`, '']}
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #E7E5E0',
                            fontSize: '12px',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                        <Area
                          type="monotone"
                          dataKey="revenueUsd"
                          name="Est. Revenue (USD)"
                          stroke="#16A34A"
                          fill="url(#revGrad)"
                          strokeWidth={2.25}
                        />
                        <Area
                          type="monotone"
                          dataKey="expensesUsd"
                          name="Est. Expenses (USD)"
                          stroke="#DB2777"
                          fill="url(#expGrad)"
                          strokeWidth={2.25}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="lg:col-span-5 p-4 sm:p-5">
                  <h3 className="text-sm font-bold text-stone-900">
                    Monthly OpEx Breakdown (AI Estimate)
                  </h3>
                  <p className="text-xs text-stone-500 mb-3">
                    Estimated monthly operating budget by cost center
                  </p>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.financial.costBreakdown}
                        layout="vertical"
                        margin={{ left: 10, right: 16 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" />
                        <XAxis
                          type="number"
                          tick={{ fontSize: 11, fill: '#57534E' }}
                          tickFormatter={(v) => `$${v}`}
                        />
                        <YAxis
                          type="category"
                          dataKey="category"
                          width={110}
                          tick={{ fontSize: 11, fill: '#44403C' }}
                        />
                        <Tooltip
                          formatter={(val) => [`$${Number(val).toLocaleString()}/mo`, 'Estimate']}
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #E7E5E0',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="monthlyEstimateUsd" radius={[0, 5, 5, 0]}>
                          {data.financial.costBreakdown.map((_entry, idx) => (
                            <Cell key={idx} fill={OPEX_COLORS[idx % OPEX_COLORS.length]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Pricing Tiers — Unified Hairline Grid */}
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
                  <h3 className="text-sm font-bold text-stone-900">
                    Recommended Pricing Architecture (AI Estimate)
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
                  {data.financial.pricingStrategies.map((tier, idx) => (
                    <div key={idx} className="p-4 sm:p-5">
                      <div className="text-xs text-stone-500">{tier.targetCustomer}</div>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="text-base font-bold text-stone-900">{tier.tierName}</span>
                        <span className="text-lg font-extrabold font-mono tabular-nums text-pink-700">
                          ${tier.monthlyPriceUsd}/mo
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-stone-600 leading-relaxed">
                        {tier.includedValue}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-3 bg-amber-50/50 border-t border-stone-200 flex flex-wrap gap-6 text-xs text-stone-700">
                  <div>
                    Est. CAC:{' '}
                    <span className="font-mono font-bold text-stone-900 tabular-nums">
                      ${data.financial.breakEvenAssumptions.estimatedCacUsd}
                    </span>
                  </div>
                  <div>
                    Est. ARPU:{' '}
                    <span className="font-mono font-bold text-stone-900 tabular-nums">
                      ${data.financial.breakEvenAssumptions.estimatedArpuUsd}/mo
                    </span>
                  </div>
                  <div className="flex-1 min-w-[260px]">
                    Assumptions: {data.financial.breakEvenAssumptions.assumptionsNote}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TECHNICAL TAB */}
          {activeTab === 'technical' && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="p-4 sm:p-5 space-y-3 border-b border-stone-200">
                  <h3 className="text-sm font-bold text-stone-900">
                    Technical Feasibility Assessment ({data.technical.rating})
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">{data.technical.summary}</p>
                  <div className="pt-2 border-t border-stone-100">
                    <div className="text-xs font-bold text-stone-800">
                      Development Complexity Breakdown
                    </div>
                    <p className="mt-1 text-sm text-stone-600">
                      {data.technical.developmentComplexity}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                  <div className="p-4 sm:p-5">
                    <h4 className="text-sm font-bold text-stone-900">Required Technologies</h4>
                    <div className="mt-2.5 divide-y divide-stone-100">
                      {data.technical.requiredTechnologies.map((tech, idx) => (
                        <div key={idx} className="py-2 flex items-center justify-between text-sm">
                          <div>
                            <span className="font-semibold text-stone-900">{tech.technology}</span>
                            <span className="text-xs text-stone-500 ml-2">· {tech.layer}</span>
                          </div>
                          <span className="text-xs font-mono font-semibold text-green-700">
                            {tech.maturity}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 sm:p-5">
                    <h4 className="text-sm font-bold text-stone-900">Infrastructure Requirements</h4>
                    <ul className="mt-2.5 space-y-1.5 text-sm text-stone-600">
                      {data.technical.infrastructureRequirements.map((req, idx) => (
                        <li key={idx}>• {req}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
                  <h4 className="text-sm font-bold text-stone-900">
                    Technical Risks &amp; Mitigations
                  </h4>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50/40 text-xs text-stone-500">
                        <th className="py-2.5 px-5">Risk</th>
                        <th className="py-2.5 px-4">Severity</th>
                        <th className="py-2.5 px-5">Mitigation Plan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {data.technical.technicalRisks.map((r, idx) => (
                        <tr key={idx}>
                          <td className="py-2.5 px-5 font-semibold text-stone-900">{r.risk}</td>
                          <td className="py-2.5 px-4 font-mono text-xs">
                            <span
                              className={
                                r.severity === 'High'
                                  ? 'text-pink-700 font-bold'
                                  : r.severity === 'Medium'
                                    ? 'text-amber-700 font-bold'
                                    : 'text-green-700 font-bold'
                              }
                            >
                              {r.severity}
                            </span>
                          </td>
                          <td className="py-2.5 px-5 text-stone-600">{r.mitigation}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* BUSINESS TAB */}
          {activeTab === 'business' && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="p-4 sm:p-5 space-y-3 border-b border-stone-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-stone-900">
                    Business Viability ({data.business.rating})
                  </h3>
                  <span className="text-xs font-mono text-green-700 font-semibold">
                    Demand Evidence:{' '}
                    {data.business.demandBasis === 'verified_web'
                      ? 'Grounded in Web Search'
                      : 'AI Estimate'}
                  </span>
                </div>
                <p className="text-sm text-stone-600 leading-relaxed">{data.business.summary}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-stone-100">
                  <div>
                    <div className="text-xs font-bold text-stone-800">Market Demand Evidence</div>
                    <p className="mt-1 text-sm text-stone-600">
                      {data.business.marketDemandEvidence}
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-stone-800">Scalability Profile</div>
                    <p className="mt-1 text-sm text-stone-600">
                      {data.business.scalabilityAssessment}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                <div className="p-4 sm:p-5 space-y-4">
                  <div>
                    <h4 className="text-sm font-bold text-stone-900">Customer Acquisition Plan</h4>
                    <ul className="mt-2 space-y-1.5 text-sm text-stone-600">
                      {data.business.customerAcquisitionPlan.map((step, idx) => (
                        <li key={idx}>• {step}</li>
                      ))}
                    </ul>
                  </div>

                  {data.business.operationalChallenges &&
                    data.business.operationalChallenges.length > 0 && (
                      <div className="pt-3 border-t border-stone-100">
                        <h4 className="text-sm font-bold text-stone-900">
                          Operational Challenges
                        </h4>
                        <ul className="mt-2 space-y-1.5 text-sm text-stone-600">
                          {data.business.operationalChallenges.map((ch, idx) => (
                            <li key={idx}>• {ch}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                </div>

                <div className="p-4 sm:p-5">
                  <h4 className="text-sm font-bold text-stone-900">
                    Business Risks &amp; Mitigations
                  </h4>
                  <div className="mt-2.5 divide-y divide-stone-100">
                    {data.business.businessRisks.map((r, idx) => (
                      <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-stone-900">{r.risk}</span>
                          <span className="text-xs font-mono text-amber-700 font-semibold">
                            {r.severity}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-stone-600">{r.mitigation}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VERIFIED VS ESTIMATED LEDGER TAB */}
          {activeTab === 'ledger' && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
                <h3 className="text-sm font-bold text-stone-900">
                  Epistemic Audit Ledger — Verified Facts vs. AI Estimates
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/40 text-xs text-stone-500">
                      <th className="py-2.5 px-5">Claim or Metric</th>
                      <th className="py-2.5 px-4">Classification</th>
                      <th className="py-2.5 px-5">Source or Modeling Assumption</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {data.verifiedVsEstimatedLedger.map((entry, idx) => (
                      <tr key={idx} className="hover:bg-amber-50/30">
                        <td className="py-2.5 px-5 font-semibold text-stone-900">{entry.claim}</td>
                        <td className="py-2.5 px-4 font-mono text-xs whitespace-nowrap">
                          <span
                            className={
                              entry.classification === 'Verified Source'
                                ? 'text-green-700 font-bold'
                                : 'text-amber-700 font-bold'
                            }
                          >
                            {entry.classification}
                          </span>
                        </td>
                        <td className="py-2.5 px-5 text-stone-600">{entry.sourceOrAssumption}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
