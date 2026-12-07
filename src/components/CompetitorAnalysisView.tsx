import { AlertCircle, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import type { CompetitorAnalysisOutput } from '../../shared/types';
import { sanitizeExternalUrl } from '../lib/exports';
import { StageEmptyState, StageHeader } from './StageHeader';

interface CompetitorAnalysisViewProps {
  data?: CompetitorAnalysisOutput;
  startupName?: string;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

const COMP_ACCENT_DOTS = ['bg-pink-600', 'bg-amber-500', 'bg-green-600', 'bg-rose-500'];

export function CompetitorAnalysisView({
  data,
  startupName,
  isRunning,
  error,
  onRun,
}: CompetitorAnalysisViewProps) {
  const competitorNames = (data?.competitors || []).map((c) => c.name);

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="competitor_analysis"
        generatedAt={data?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
      />

      {isRunning && data && (
        <div className="bg-pink-50 border border-pink-200 text-pink-950 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 className="w-4 h-4 text-pink-700 animate-spin shrink-0" />
            <span className="truncate font-medium">
              Scanning real competitors, pricing models, and market positioning gaps...
            </span>
          </div>
          <span className="text-xs font-mono font-semibold text-pink-700 whitespace-nowrap shrink-0">
            Live Discovery
          </span>
        </div>
      )}

      {!data ? (
        <StageEmptyState
          agentKey="competitor_analysis"
          isRunning={isRunning}
          onRun={() => onRun()}
        />
      ) : (
        <div className="space-y-4">
          {/* Web Grounding Status Strip */}
          <div
            className={`flex items-start gap-2.5 px-4 py-3 rounded-xl border text-sm ${
              data.searchAvailability.webSearchActive
                ? 'bg-green-50 border-green-200 text-green-950'
                : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            {data.searchAvailability.webSearchActive ? (
              <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-semibold text-xs sm:text-sm">
                {data.searchAvailability.webSearchActive
                  ? `Competitors grounded via ${data.searchAvailability.provider} (${data.verifiedSources.length} references · Retrieved ${new Date(data.retrievedAt || data.generatedAt).toLocaleString()})`
                  : `AI-Generated Analysis (Live Competitor Search Unavailable) · Retrieved ${new Date(data.retrievedAt || data.generatedAt).toLocaleString()}`}
              </div>
              {data.searchAvailability.limitationNotice && (
                <p className="mt-0.5 text-xs opacity-90">
                  {data.searchAvailability.limitationNotice}
                </p>
              )}
            </div>
          </div>

          {/* Landscape Summary + Competitors Unified Panel */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="indian-accent-strip" />
            <div className="p-4 sm:p-5 border-b border-stone-200">
              <h2 className="text-sm font-bold text-stone-900">Competitive Landscape Summary</h2>
              <p className="mt-1.5 text-sm text-stone-600 leading-relaxed max-w-5xl">
                {data.landscapeSummary}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
              {data.competitors.map((comp, idx) => {
                const siteHref = sanitizeExternalUrl(comp.website);
                const srcHref = sanitizeExternalUrl(comp.sourceUrl);
                const dotColor = COMP_ACCENT_DOTS[idx % COMP_ACCENT_DOTS.length];
                return (
                  <div
                    key={idx}
                    className="p-4 sm:p-5 flex flex-col justify-between gap-3 border-b border-stone-200"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[11px] font-mono text-stone-500">
                            {comp.category} Competitor · Pricing (
                            {comp.pricingBasis === 'verified_web' ? 'Verified' : 'Estimate'})
                            {comp.publicationDate && comp.publicationDate !== 'Not listed'
                              ? ` · ${comp.publicationDate}`
                              : ''}
                          </div>
                          <h3 className="mt-1 text-base font-bold text-stone-900 flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                            {comp.name}
                          </h3>
                          {comp.positioning && (
                            <p className="text-xs text-pink-700 font-semibold mt-0.5">
                              Positioning: {comp.positioning}
                            </p>
                          )}
                        </div>
                        {siteHref && (
                          <a
                            href={siteHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-pink-700 hover:text-pink-900 whitespace-nowrap shrink-0"
                          >
                            Website
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>

                      <p className="mt-2 text-sm text-stone-600 leading-relaxed">{comp.summary}</p>
                      <p className="mt-2 text-xs text-stone-800 bg-amber-50/70 border border-amber-200/70 rounded-lg px-3 py-1.5">
                        <span className="font-semibold text-stone-900">Pricing:</span>{' '}
                        {comp.pricingModel}
                      </p>

                      <div className="mt-3 pt-3 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div>
                          <div className="font-bold text-green-700 mb-1">Strengths</div>
                          <ul className="space-y-1 text-stone-600">
                            {comp.strengths.map((s, i) => (
                              <li key={i}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-bold text-pink-700 mb-1">Weaknesses</div>
                          <ul className="space-y-1 text-stone-600">
                            {comp.weaknesses.map((w, i) => (
                              <li key={i}>• {w}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>

                    {srcHref && (
                      <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between text-xs gap-2">
                        <span className="text-stone-400 shrink-0">Source citation</span>
                        <a
                          href={srcHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-pink-700 hover:underline truncate max-w-[260px]"
                        >
                          {srcHref}
                        </a>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Capability Comparison Matrix */}
          {data.comparisonMatrix.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
                <h3 className="text-sm font-bold text-stone-900">Capability Comparison Matrix</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50/40 text-xs font-semibold text-stone-500">
                      <th className="py-2.5 px-5 min-w-[170px]">Capability</th>
                      <th className="py-2.5 px-4 text-pink-800 font-bold min-w-[190px] bg-pink-50/60">
                        {startupName || 'Our Startup'}
                      </th>
                      {competitorNames.map((name) => (
                        <th key={name} className="py-2.5 px-4 min-w-[150px]">
                          {name}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 text-sm">
                    {data.comparisonMatrix.map((row, idx) => (
                      <tr key={idx} className="hover:bg-stone-50/60">
                        <td className="py-3 px-5 font-semibold text-stone-900 align-top">
                          {row.capability}
                        </td>
                        <td className="py-3 px-4 text-pink-950 bg-pink-50/40 font-semibold align-top">
                          {row.ourStartup}
                        </td>
                        {competitorNames.map((name) => (
                          <td key={name} className="py-3 px-4 text-stone-600 align-top">
                            {row.competitorCoverage?.[name] || 'Not specified'}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Unified 2-Column Market Gaps & Differentiation Strategies */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
            <div className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-stone-900 mb-3">Identified Market Gaps</h3>
              <div className="divide-y divide-stone-100">
                {data.marketGaps.map((gap, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="text-sm font-bold text-stone-900">{gap.gap}</div>
                    <p className="mt-1 text-sm text-stone-600">{gap.evidence}</p>
                    <p className="mt-1 text-xs text-pink-700 font-semibold">
                      Opportunity Lever: {gap.opportunityLever}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-stone-900 mb-3">
                Differentiation &amp; Moat Strategies
              </h3>
              <div className="divide-y divide-stone-100">
                {data.differentiationStrategies.map((diff, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0">
                    <div className="text-sm font-bold text-stone-900">{diff.strategy}</div>
                    <p className="mt-1 text-sm text-stone-600">{diff.executionPlan}</p>
                    <p className="mt-1 text-xs text-green-700 font-semibold">
                      Defensibility: {diff.defensibility}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
