import {
  ArrowRightLeft,
  CheckSquare,
  GitCommitHorizontal,
  Loader2,
  Send,
  Square,
} from 'lucide-react';
import { useState } from 'react';
import type { AgentKey, InvestorFeedbackOutput, ProjectVersion } from '../../shared/types';
import { AGENT_METADATA } from '../../shared/types';
import investorPartnerAvatarImg from '../assets/images/investor_partner_avatar_1796483613351.jpg';
import { StageEmptyState, StageHeader } from './StageHeader';

interface InvestorFeedbackViewProps {
  data?: InvestorFeedbackOutput;
  versions: ProjectVersion[];
  activeVersionNumber: number;
  isRunning: boolean;
  isRevising: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
  onSubmitRevision: (payload: {
    feedback: string;
    summaryNote: string;
    targetStages: AgentKey[];
  }) => Promise<void>;
  onSelectVersion: (versionNumber: number) => void;
}

export function InvestorFeedbackView({
  data,
  versions,
  activeVersionNumber,
  isRunning,
  isRevising,
  error,
  onRun,
  onSubmitRevision,
  onSelectVersion,
}: InvestorFeedbackViewProps) {
  const [selectedImprovementIds, setSelectedImprovementIds] = useState<string[]>([]);
  const [customFeedback, setCustomFeedback] = useState('');
  const [summaryNote, setSummaryNote] = useState('');
  const [compareA, setCompareA] = useState<number>(
    versions.length >= 2 ? versions[1].versionNumber : versions[0]?.versionNumber || 1,
  );
  const [compareB, setCompareB] = useState<number>(versions[0]?.versionNumber || 1);

  const toggleImprovement = (id: string) => {
    setSelectedImprovementIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleRevisionSubmit = async () => {
    if (!data) return;
    const selectedItems = data.actionableImprovements.filter((imp) =>
      selectedImprovementIds.includes(imp.id),
    );
    const combinedFeedbackParts = [
      ...selectedItems.map((item) => `[${item.title}]: ${item.recommendation}`),
      customFeedback.trim(),
    ].filter(Boolean);

    if (combinedFeedbackParts.length === 0) return;

    const targetStages = Array.from(
      new Set<AgentKey>([
        ...selectedItems.map((item) => item.targetAgent),
        'idea_expansion',
        'feasibility_analysis',
        'pitch_deck',
        'investor_feedback',
      ]),
    );

    await onSubmitRevision({
      feedback: combinedFeedbackParts.join('\n'),
      summaryNote:
        summaryNote.trim() ||
        `Addressed ${selectedItems.length || 'founder'} investor feedback items`,
      targetStages,
    });

    setSelectedImprovementIds([]);
    setCustomFeedback('');
    setSummaryNote('');
  };

  const versionA = versions.find((v) => v.versionNumber === compareA);
  const versionB = versions.find((v) => v.versionNumber === compareB);

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="investor_feedback"
        generatedAt={data?.generatedAt}
        isRunning={isRunning || isRevising}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
      />

      {!data ? (
        <StageEmptyState
          agentKey="investor_feedback"
          isRunning={isRunning}
          onRun={() => onRun()}
        />
      ) : (
        <div className="space-y-4">
          {/* Unified Indian Executive Investor Partner Verdict Panel */}
          <div className="hero-indian-surface border border-stone-200 rounded-xl overflow-hidden shadow-xs">
            <div className="indian-accent-strip" />
            <div className="p-5 sm:p-6 flex flex-col md:flex-row gap-5 items-start">
              <img
                src={investorPartnerAvatarImg}
                alt={data.investorPersona.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-stone-200 shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-xl font-bold text-stone-900">
                      {data.investorPersona.name}
                    </h2>
                    <p className="text-xs text-pink-700 font-mono font-semibold mt-0.5">
                      {data.investorPersona.title} · {data.investorPersona.fundFocus}
                    </p>
                  </div>
                  <div className="md:text-right">
                    <div className="text-xs font-mono text-stone-500">
                      IC Verdict (v{activeVersionNumber})
                    </div>
                    <div
                      className={`text-lg font-extrabold ${
                        data.investmentVerdict === 'Strong Interest'
                          ? 'text-green-700'
                          : data.investmentVerdict === 'Follow Closely'
                            ? 'text-amber-700'
                            : 'text-pink-700'
                      }`}
                    >
                      {data.investmentVerdict}
                    </div>
                  </div>
                </div>
                <p className="mt-2.5 text-sm text-stone-700 leading-relaxed">
                  {data.readinessSummary}
                </p>
              </div>
            </div>

            {/* Unified 2-Column Investment Strengths & Weaknesses */}
            <div className="border-t border-stone-200 bg-white grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
              <div className="p-4 sm:p-5 space-y-3">
                <h3 className="text-sm font-bold text-green-800">
                  Investment Strengths &amp; Timing
                </h3>
                <ul className="space-y-1.5 text-sm text-stone-700">
                  {data.businessPotential.strengths.map((s, idx) => (
                    <li key={idx}>• {s}</li>
                  ))}
                </ul>
                <div className="pt-3 border-t border-stone-100 space-y-1.5 text-sm text-stone-600">
                  <p>
                    <span className="font-semibold text-stone-900">Market Timing:</span>{' '}
                    {data.businessPotential.marketTimingAssessment}
                  </p>
                  <p>
                    <span className="font-semibold text-stone-900">Scalability View:</span>{' '}
                    {data.businessPotential.scalabilityView}
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-5">
                <h3 className="text-sm font-bold text-pink-800">
                  Weaknesses, Risks &amp; Red Flags
                </h3>
                <div className="mt-2.5 divide-y divide-stone-100">
                  {data.weaknessesAndRisks.map((w, idx) => (
                    <div key={idx} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-stone-900">{w.area}</span>
                        <span
                          className={`text-xs font-mono font-bold ${
                            w.severity === 'Critical'
                              ? 'text-pink-700'
                              : w.severity === 'Moderate'
                                ? 'text-amber-700'
                                : 'text-stone-600'
                          }`}
                        >
                          {w.severity}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-stone-600">{w.critique}</p>
                      <p className="mt-1 text-xs text-stone-500">
                        Fundraising Impact: {w.impactOnFundraising}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Challenging Partner-Meeting Questions */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">
                Challenging Partner-Meeting Questions
              </h3>
            </div>
            <div className="divide-y divide-stone-100">
              {data.challengingQuestions.map((q, idx) => (
                <div key={idx} className="px-5 py-3.5 space-y-1.5">
                  <div className="text-sm font-bold text-stone-900">
                    Q{idx + 1}. {q.question}
                  </div>
                  <p className="text-xs text-stone-500">
                    <span className="font-semibold text-stone-700">Why VCs ask:</span>{' '}
                    {q.whyInvestorsAsk}
                  </p>
                  <p className="text-sm text-green-950 bg-green-50/70 border border-green-200/80 rounded-lg px-3.5 py-2.5">
                    <span className="font-bold">Preparation Direction:</span>{' '}
                    {q.suggestedAnswerDirection}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Iterative Startup Refinement Studio */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-200 bg-amber-50/60">
              <div className="text-[11px] font-mono text-pink-700 font-semibold uppercase tracking-wider">
                Iterative Refinement · Fork Next Version (v{versions[0]?.versionNumber + 1 || 2})
              </div>
              <h3 className="mt-0.5 text-sm font-bold text-stone-900">
                Incorporate Feedback &amp; Generate Improved Startup Version
              </h3>
              <p className="mt-0.5 text-xs text-stone-600">
                Select investor improvement items below and/or add your own founder pivot notes.
                Submitting forks a new tracked version in SQLite for side-by-side comparison.
              </p>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg overflow-hidden">
                {data.actionableImprovements.map((imp) => {
                  const checked = selectedImprovementIds.includes(imp.id);
                  return (
                    <button
                      key={imp.id}
                      type="button"
                      onClick={() => toggleImprovement(imp.id)}
                      className={`w-full text-left p-3 transition-colors flex items-start gap-3 ${
                        checked ? 'bg-pink-50/70' : 'bg-white hover:bg-stone-50'
                      }`}
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-pink-700 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-stone-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold text-stone-900">{imp.title}</span>
                          <span className="text-xs font-mono text-amber-800">
                            Targets {AGENT_METADATA[imp.targetAgent]?.shortName || imp.targetAgent}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-stone-600">{imp.recommendation}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-stone-700 mb-1.5">
                    Additional Founder Revision Notes
                  </label>
                  <textarea
                    rows={3}
                    value={customFeedback}
                    onChange={(e) => setCustomFeedback(e.target.value)}
                    placeholder="e.g., Narrow ICP to 50-200 employee clinics, lower starter tier to $199/mo, and add compliance audit logging..."
                    className="w-full px-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:bg-white focus:border-pink-600"
                  />
                </div>
                <div className="flex flex-col justify-between gap-3">
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5">
                      Version Summary Label
                    </label>
                    <input
                      type="text"
                      value={summaryNote}
                      onChange={(e) => setSummaryNote(e.target.value)}
                      placeholder="e.g., Tightened ICP & pricing"
                      className="w-full px-3 py-2 text-sm bg-stone-50 border border-stone-200 rounded-lg focus:outline-none focus:bg-white focus:border-pink-600"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={
                      isRevising ||
                      isRunning ||
                      (selectedImprovementIds.length === 0 && customFeedback.trim().length < 5)
                    }
                    onClick={handleRevisionSubmit}
                    className="btn-primary-gradient inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white rounded-lg disabled:opacity-50"
                  >
                    {isRevising ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Revising Startup...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        Create Revised Version
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Version History & Side-by-Side Comparison */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                <GitCommitHorizontal className="w-4 h-4 text-green-700" />
                Version History &amp; Comparison ({versions.length} versions saved)
              </h3>
            </div>

            <div className="divide-y divide-stone-100">
              {versions.map((ver) => (
                <div
                  key={ver.versionNumber}
                  className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-pink-700">
                        v{ver.versionNumber}
                      </span>
                      <span className="text-stone-800 font-semibold">{ver.summaryNote}</span>
                      {ver.versionNumber === activeVersionNumber && (
                        <span className="text-xs font-mono text-green-700 font-semibold">
                          · Viewing
                        </span>
                      )}
                    </div>
                    {ver.feedbackApplied && (
                      <p className="text-xs text-stone-500 mt-0.5 line-clamp-1">
                        Feedback: {ver.feedbackApplied}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectVersion(ver.versionNumber)}
                    className="px-3 py-1 text-xs font-semibold text-pink-800 bg-pink-50 border border-pink-200 rounded-lg hover:bg-pink-100 whitespace-nowrap"
                  >
                    Switch to v{ver.versionNumber}
                  </button>
                </div>
              ))}
            </div>

            {versions.length >= 2 && versionA && versionB && (
              <div className="p-4 sm:p-5 border-t border-stone-200 space-y-3 bg-stone-50/40">
                <div className="flex flex-wrap items-center gap-2.5 text-xs">
                  <ArrowRightLeft className="w-4 h-4 text-amber-700" />
                  <span className="font-bold text-stone-900">Side-by-Side Diff:</span>
                  <select
                    value={compareA}
                    onChange={(e) => setCompareA(Number(e.target.value))}
                    className="px-2.5 py-1 text-xs font-mono bg-white border border-stone-200 rounded-md"
                  >
                    {versions.map((v) => (
                      <option key={v.versionNumber} value={v.versionNumber}>
                        Version v{v.versionNumber}
                      </option>
                    ))}
                  </select>
                  <span className="text-stone-400">vs.</span>
                  <select
                    value={compareB}
                    onChange={(e) => setCompareB(Number(e.target.value))}
                    className="px-2.5 py-1 text-xs font-mono bg-white border border-stone-200 rounded-md"
                  >
                    {versions.map((v) => (
                      <option key={v.versionNumber} value={v.versionNumber}>
                        Version v{v.versionNumber}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto border border-stone-200 rounded-lg bg-white">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50 text-stone-500">
                        <th className="py-2 px-4 w-44">Dimension</th>
                        <th className="py-2 px-4 font-mono">v{versionA.versionNumber}</th>
                        <th className="py-2 px-4 font-mono">v{versionB.versionNumber}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-stone-800">Tagline</td>
                        <td className="py-2.5 px-4 text-stone-600">
                          {versionA.state.idea_expansion?.tagline || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-stone-900">
                          {versionB.state.idea_expansion?.tagline || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-stone-800">
                          Feasibility Verdict
                        </td>
                        <td className="py-2.5 px-4 text-stone-600">
                          {versionA.state.feasibility_analysis?.overallVerdict || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-stone-900">
                          {versionB.state.feasibility_analysis?.overallVerdict || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-stone-800">
                          Est. MVP Cost / OpEx
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-stone-600">
                          {versionA.state.feasibility_analysis
                            ? `$${versionA.state.feasibility_analysis.financial.estimatedMvpCostUsd.toLocaleString()} / $${versionA.state.feasibility_analysis.financial.monthlyOpExUsd.toLocaleString()}/mo`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-stone-900">
                          {versionB.state.feasibility_analysis
                            ? `$${versionB.state.feasibility_analysis.financial.estimatedMvpCostUsd.toLocaleString()} / $${versionB.state.feasibility_analysis.financial.monthlyOpExUsd.toLocaleString()}/mo`
                            : '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-stone-800">Target Raise</td>
                        <td className="py-2.5 px-4 text-stone-600">
                          {versionA.state.pitch_deck?.targetRaiseAmount || '—'}
                        </td>
                        <td className="py-2.5 px-4 text-stone-900">
                          {versionB.state.pitch_deck?.targetRaiseAmount || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2.5 px-4 font-semibold text-stone-800">
                          VC Partner Verdict
                        </td>
                        <td className="py-2.5 px-4 font-semibold text-stone-700">
                          {versionA.state.investor_feedback?.investmentVerdict || '—'}
                        </td>
                        <td className="py-2.5 px-4 font-bold text-pink-700">
                          {versionB.state.investor_feedback?.investmentVerdict || '—'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
