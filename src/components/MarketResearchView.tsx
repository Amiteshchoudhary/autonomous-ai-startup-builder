import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Radar,
  TrendingUp,
} from 'lucide-react';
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
import type { MarketResearchOutput } from '../../shared/types';
import { sanitizeExternalUrl } from '../lib/exports';
import { StageEmptyState, StageHeader } from './StageHeader';

interface MarketResearchViewProps {
  data?: MarketResearchOutput;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

const IMPACT_SCORE: Record<string, { score: number; color: string }> = {
  High: { score: 92, color: '#16A34A' },
  Medium: { score: 66, color: '#EAB308' },
  Emerging: { score: 45, color: '#DB2777' },
};

export function MarketResearchView({
  data,
  isRunning,
  error,
  onRun,
}: MarketResearchViewProps) {
  const trendChartData = useMemo(() => {
    if (!data?.marketTrends) return [];
    return data.marketTrends.map((t, idx) => {
      const mapping = IMPACT_SCORE[t.impact] || { score: 60, color: '#CA8A04' };
      return {
        label: `Trend 0${idx + 1}`,
        fullTrend: t.trend,
        impact: t.impact,
        score: mapping.score,
        color: mapping.color,
        basis: t.dataBasis === 'verified_web' ? 'Verified Web' : 'AI Synthesis',
      };
    });
  }, [data?.marketTrends]);

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="market_research"
        generatedAt={data?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
      />

      {/* Live Research Activity Strip */}
      {isRunning && data && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <Loader2 className="w-4 h-4 text-amber-700 animate-spin shrink-0" />
            <span className="truncate font-medium">
              Live Google Search Grounding in progress — refreshing market trends, demand signals,
              and citations...
            </span>
          </div>
          <span className="text-xs font-mono font-semibold text-pink-700 whitespace-nowrap shrink-0">
            Live Research
          </span>
        </div>
      )}

      {!data ? (
        <StageEmptyState agentKey="market_research" isRunning={isRunning} onRun={() => onRun()} />
      ) : (
        <div className="space-y-4">
          {/* Transparent Live Web Search Status Strip */}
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
                  ? `Live Web Research Verified (${data.searchAvailability.provider}) · ${data.verifiedSources.length} cited sources · Retrieved ${new Date(data.retrievedAt || data.generatedAt).toLocaleString()}`
                  : `AI-Generated Analysis (Live Search Unavailable) · Retrieved ${new Date(data.retrievedAt || data.generatedAt).toLocaleString()}`}
              </div>
              {data.searchAvailability.limitationNotice && (
                <p className="mt-0.5 text-xs opacity-90">
                  {data.searchAvailability.limitationNotice}
                </p>
              )}
            </div>
          </div>

          {/* Unified 3-Column Market Overview, Size & Demand Panel */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="indian-accent-strip" />
            <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
              <div className="p-4 sm:p-5">
                <h2 className="text-sm font-bold text-stone-900">Market Overview</h2>
                <p className="mt-2 text-sm text-stone-600 leading-relaxed">{data.overview}</p>
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-stone-900">Market Size &amp; Growth</h2>
                  <span className="text-[11px] font-mono text-green-700 font-semibold">
                    {data.marketSizeAndGrowth?.dataBasis === 'verified_web'
                      ? 'Sourced'
                      : 'AI Estimate'}
                  </span>
                </div>
                <p className="mt-2 text-sm text-stone-600 leading-relaxed">
                  {data.marketSizeAndGrowth?.summary}
                </p>
                {data.marketSizeAndGrowth?.growthDrivers?.length > 0 && (
                  <ul className="mt-2.5 space-y-1 text-xs text-stone-700">
                    {data.marketSizeAndGrowth.growthDrivers.map((d, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="p-4 sm:p-5">
                <h2 className="text-sm font-bold text-stone-900">Customer Demand Signals</h2>
                <p className="mt-2 text-sm text-stone-600 leading-relaxed">
                  {data.customerDemandAnalysis}
                </p>
              </div>
            </div>
          </div>

          {/* Unified 2-Column Trend Impact Chart & Researched Pain Points */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
            <div className="lg:col-span-5 p-4 sm:p-5">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-green-700" />
                Trend Impact Signal Profile
              </h3>
              <p className="text-xs text-stone-500 mt-0.5 mb-3">
                Relative impact classification across discovered industry shifts.
              </p>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendChartData} margin={{ top: 8, right: 8, left: -24, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E7E5E0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#57534E' }} />
                    <YAxis
                      domain={[0, 100]}
                      ticks={[0, 45, 66, 92]}
                      tickFormatter={(v) =>
                        v === 92 ? 'High' : v === 66 ? 'Med' : v === 45 ? 'Emrg' : ''
                      }
                      tick={{ fontSize: 10, fill: '#78716C' }}
                    />
                    <Tooltip
                      formatter={(_val, _name, item) => [
                        `${item?.payload?.impact} (${item?.payload?.basis})`,
                        'Signal',
                      ]}
                      labelFormatter={(_l, payload) => payload?.[0]?.payload?.fullTrend || ''}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E7E5E0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="score" radius={[5, 5, 0, 0]}>
                      {trendChartData.map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 p-4 sm:p-5">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2 mb-3">
                <Radar className="w-4 h-4 text-pink-700" />
                Researched Customer Pain Points
              </h3>
              <div className="divide-y divide-stone-100">
                {(data.customerPainPoints || []).map((pp, idx) => (
                  <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-stone-900">{pp.painPoint}</span>
                      <span
                        className={`text-xs font-mono font-semibold shrink-0 ${
                          pp.severity === 'High'
                            ? 'text-pink-700'
                            : pp.severity === 'Medium'
                              ? 'text-amber-700'
                              : 'text-green-700'
                        }`}
                      >
                        {pp.severity}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-stone-600 leading-relaxed">{pp.evidence}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Industry Trends & Cited Evidence */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">
                Industry Trends &amp; Cited Evidence
              </h3>
            </div>
            <div className="divide-y divide-stone-100">
              {data.marketTrends.map((item, idx) => {
                const safeHref = sanitizeExternalUrl(item.sourceUrl);
                return (
                  <div key={idx} className="px-5 py-3.5 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-stone-900">{item.trend}</h4>
                      <div className="text-xs font-mono text-stone-500">
                        <span>Impact: {item.impact}</span>
                        <span className="mx-1.5">·</span>
                        <span>Published: {item.publicationDate || 'Not listed'}</span>
                        <span className="mx-1.5">·</span>
                        <span
                          className={
                            item.dataBasis === 'verified_web'
                              ? 'text-green-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {item.dataBasis === 'verified_web' ? 'Verified Web Source' : 'AI Synthesis'}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-stone-600 leading-relaxed">{item.evidence}</p>
                    {safeHref && (
                      <a
                        href={safeHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-700 hover:text-pink-900 pt-0.5"
                      >
                        <Globe className="w-3.5 h-3.5 text-green-700" />
                        <span className="truncate max-w-md">{item.sourceTitle || safeHref}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Target Market Segments Table */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">Target Market Segments</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50/40 text-xs font-semibold text-stone-500">
                    <th className="py-2.5 px-5">Segment</th>
                    <th className="py-2.5 px-4">Demand Signal</th>
                    <th className="py-2.5 px-4">Sizing Note</th>
                    <th className="py-2.5 px-5 text-right">Data Basis</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-sm">
                  {data.targetSegments.map((seg, idx) => (
                    <tr key={idx} className="hover:bg-amber-50/30 transition-colors">
                      <td className="py-3 px-5 align-top">
                        <div className="font-semibold text-stone-900">{seg.segmentName}</div>
                        <div className="text-xs text-stone-500 mt-0.5">{seg.profile}</div>
                      </td>
                      <td className="py-3 px-4 align-top text-stone-700">{seg.demandSignal}</td>
                      <td className="py-3 px-4 align-top text-stone-700">
                        {seg.estimatedSizeNote}
                      </td>
                      <td className="py-3 px-5 align-top text-right font-mono text-xs whitespace-nowrap">
                        <span
                          className={
                            seg.dataBasis === 'verified_web'
                              ? 'text-green-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {seg.dataBasis === 'verified_web' ? 'Verified' : 'AI Estimate'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* High-Leverage Market Opportunities — Unified Hairline Grid */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">
                High-Leverage Market Opportunities
              </h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
              {data.marketOpportunities.map((opp, idx) => {
                const barrierWidth =
                  opp.entryBarrier === 'Low' ? '34%' : opp.entryBarrier === 'Medium' ? '66%' : '92%';
                const barrierColor =
                  opp.entryBarrier === 'Low'
                    ? 'bg-green-600'
                    : opp.entryBarrier === 'Medium'
                      ? 'bg-amber-500'
                      : 'bg-pink-600';
                return (
                  <div key={idx} className="p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between text-xs font-mono text-stone-500">
                        <span>Opportunity 0{idx + 1}</span>
                        <span className="font-semibold text-pink-700">
                          Barrier: {opp.entryBarrier}
                        </span>
                      </div>
                      <h4 className="mt-1.5 text-sm font-bold text-stone-900">{opp.opportunity}</h4>
                      <p className="mt-1 text-sm text-stone-600 leading-relaxed">{opp.whyNow}</p>
                    </div>
                    <div className="h-1.5 w-full bg-stone-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${barrierColor} rounded-full`}
                        style={{ width: barrierWidth }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Verified Search Result Citations */}
          {data.verifiedSources.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-stone-900">
                  Verified Search Result Sources ({data.verifiedSources.length})
                </h3>
                <span className="text-xs font-mono text-stone-500">
                  Retrieved {new Date(data.retrievedAt || data.generatedAt).toLocaleString()}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-stone-200">
                {data.verifiedSources.map((src, idx) => {
                  const safeHref = sanitizeExternalUrl(src.url);
                  if (!safeHref) return null;
                  return (
                    <a
                      key={idx}
                      href={safeHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-4 hover:bg-amber-50/40 transition-colors flex flex-col justify-between gap-1.5 border-b border-stone-100 group"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-pink-800 group-hover:text-pink-600 line-clamp-2">
                          {src.title}
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-stone-400 group-hover:text-pink-600 shrink-0 mt-0.5" />
                      </div>
                      {src.snippet && (
                        <p className="text-xs text-stone-600 line-clamp-2">{src.snippet}</p>
                      )}
                      <div className="text-[11px] font-mono text-stone-500 flex flex-wrap gap-x-2">
                        <span>
                          {src.provider === 'google_search' ? 'Google Search' : 'Tavily'}
                        </span>
                        <span>·</span>
                        <span>Published: {src.publicationDate || 'Not listed'}</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          Retrieved{' '}
                          {new Date(
                            src.retrievedAt || data.retrievedAt || data.generatedAt,
                          ).toLocaleDateString()}
                        </span>
                      </div>
                    </a>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
