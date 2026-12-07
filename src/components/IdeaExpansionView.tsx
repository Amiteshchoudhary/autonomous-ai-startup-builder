import { useState } from 'react';
import type { IdeaExpansionOutput } from '../../shared/types';
import { StageEmptyState, StageHeader } from './StageHeader';

interface IdeaExpansionViewProps {
  data?: IdeaExpansionOutput;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

export function IdeaExpansionView({
  data,
  isRunning,
  error,
  onRun,
}: IdeaExpansionViewProps) {
  const [featureFilter, setFeatureFilter] = useState<
    'ALL' | 'MVP Core' | 'Phase 2' | 'Differentiator'
  >('ALL');

  const filteredFeatures = (data?.innovativeFeatures || []).filter(
    (f) => featureFilter === 'ALL' || f.priority === featureFilter,
  );

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="idea_expansion"
        generatedAt={data?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
      />

      {!data ? (
        <StageEmptyState agentKey="idea_expansion" isRunning={isRunning} onRun={() => onRun()} />
      ) : (
        <div className="space-y-4">
          {/* Unified Core Concept Dossier */}
          <div className="hero-indian-surface rounded-xl border border-stone-200 overflow-hidden shadow-xs">
            <div className="indian-accent-strip" />
            <div className="p-5 sm:p-6">
              <div className="text-[11px] font-mono font-semibold text-pink-700 uppercase tracking-wider">
                Expanded Startup Concept
              </div>
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-stone-900">
                {data.startupName}
              </h2>
              <p className="mt-1 text-sm sm:text-base font-semibold text-amber-800">
                {data.tagline}
              </p>
              <p className="mt-2.5 text-sm text-stone-700 leading-relaxed max-w-4xl">
                {data.executiveSummary}
              </p>
            </div>

            <div className="border-t border-stone-200 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200 bg-white">
              <div className="p-4 sm:p-5">
                <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-pink-700">
                  Target Problem
                </h3>
                <p className="mt-1.5 text-sm text-stone-700 leading-relaxed">
                  {data.problemStatement}
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-700">
                  Proposed Solution
                </h3>
                <p className="mt-1.5 text-sm text-stone-700 leading-relaxed">
                  {data.proposedSolution || data.valueProposition}
                </p>
              </div>
              <div className="p-4 sm:p-5">
                <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-green-700">
                  Value Proposition
                </h3>
                <p className="mt-1.5 text-sm text-stone-700 leading-relaxed">
                  {data.valueProposition}
                </p>
              </div>
            </div>

            {data.uniqueSellingPropositions && data.uniqueSellingPropositions.length > 0 && (
              <div className="border-t border-stone-200 bg-amber-50/40 p-4 sm:p-5">
                <h3 className="text-[11px] font-mono font-semibold uppercase tracking-wider text-stone-600 mb-2.5">
                  Unique Selling Propositions (USPs)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                  {data.uniqueSellingPropositions.map((usp, idx) => (
                    <div key={idx} className="text-sm text-stone-800 flex items-start gap-2">
                      <span className="font-mono text-xs font-bold text-pink-700 mt-0.5">
                        0{idx + 1}.
                      </span>
                      <span>{usp}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Improved Startup Concept Angles — Hairline-Divided Strip */}
          {data.improvedStartupConcepts && data.improvedStartupConcepts.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
                <h3 className="text-sm font-bold text-stone-900">
                  Improved Startup Concept Angles
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
                {data.improvedStartupConcepts.map((c, idx) => (
                  <div key={idx} className="p-4 sm:p-5">
                    <div className="text-xs font-mono text-pink-700 font-semibold">{c.angle}</div>
                    <h4 className="mt-1 text-sm font-bold text-stone-900">{c.conceptName}</h4>
                    <p className="mt-1 text-sm text-stone-600 leading-relaxed">{c.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Target Customer Personas — Unified Hairline Grid */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">Target Customers</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
              {data.targetCustomers.map((cust, i) => (
                <div key={i} className="flex flex-col justify-between">
                  <div className="p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          i === 0 ? 'bg-amber-500' : i === 1 ? 'bg-pink-600' : 'bg-green-600'
                        }`}
                      />
                      <div className="text-sm font-bold text-stone-900">{cust.segment}</div>
                    </div>
                    <div className="mt-1 text-xs font-mono font-semibold text-green-700">
                      WTP: {cust.willingnessToPay}
                    </div>
                    <ul className="mt-2.5 space-y-1 text-sm text-stone-600">
                      {cust.painPoints.map((pain, idx) => (
                        <li key={idx} className="leading-snug">
                          • {pain}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="px-4 sm:px-5 py-2.5 bg-stone-50/70 border-t border-stone-100 text-xs text-stone-500">
                    Primary Channel:{' '}
                    <span className="text-stone-800 font-semibold">{cust.acquisitionChannel}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Product Capabilities Filter */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 bg-stone-50/60 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  Product Capabilities &amp; Roadmap Scope
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Isolate Day-1 MVP priorities from Phase 2 expansion capabilities.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-white border border-stone-200 rounded-lg">
                {(['ALL', 'MVP Core', 'Differentiator', 'Phase 2'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFeatureFilter(tab)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-all whitespace-nowrap ${
                      featureFilter === tab
                        ? 'bg-pink-700 text-white'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab === 'ALL' ? 'All Features' : tab}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-stone-100">
              {filteredFeatures.map((feat, idx) => (
                <div
                  key={idx}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                >
                  <div>
                    <div className="text-sm font-bold text-stone-900">{feat.name}</div>
                    <p className="mt-0.5 text-sm text-stone-600">{feat.description}</p>
                  </div>
                  <div
                    className={`text-xs font-mono font-semibold whitespace-nowrap shrink-0 ${
                      feat.priority === 'MVP Core'
                        ? 'text-green-700'
                        : feat.priority === 'Differentiator'
                          ? 'text-pink-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {feat.priority}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Business Opportunities — Unified Hairline Grid */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">
                Business Opportunities &amp; Expansion Wedges
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
              {data.businessOpportunities.map((opp, idx) => (
                <div key={idx} className="p-4 sm:p-5">
                  <div className="text-xs font-mono text-amber-700 font-semibold">
                    {opp.model} · {opp.estimatedTimeline}
                  </div>
                  <h4 className="mt-1 text-sm font-bold text-stone-900">{opp.title}</h4>
                  <p className="mt-1 text-sm text-stone-600 leading-relaxed">{opp.description}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
