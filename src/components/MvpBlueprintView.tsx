import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  GitMerge,
  Layers,
  Map,
  Rocket,
  Server,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import type { MvpBlueprintOutput } from '../../shared/types';
import { StageEmptyState, StageHeader } from './StageHeader';

interface MvpBlueprintViewProps {
  data?: MvpBlueprintOutput;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

type BlueprintTab =
  | 'all'
  | 'product'
  | 'workflow'
  | 'architecture'
  | 'data_api'
  | 'delivery';

const BAR_COLORS = [
  'bg-amber-500',
  'bg-pink-600',
  'bg-green-600',
  'bg-amber-600',
  'bg-rose-500',
  'bg-green-700',
];

function methodColor(method: string): string {
  const m = method.toUpperCase();
  if (m === 'GET') return 'text-green-800 bg-green-50 border-green-200';
  if (m === 'POST') return 'text-pink-800 bg-pink-50 border-pink-200';
  if (m === 'PUT' || m === 'PATCH') return 'text-amber-800 bg-amber-50 border-amber-200';
  if (m === 'DELETE') return 'text-rose-800 bg-rose-50 border-rose-200';
  return 'text-stone-800 bg-stone-100 border-stone-200';
}

export function MvpBlueprintView({
  data,
  isRunning,
  error,
  onRun,
}: MvpBlueprintViewProps) {
  const [activeTab, setActiveTab] = useState<BlueprintTab>('all');
  const [selectedTableIdx, setSelectedTableIdx] = useState<number>(0);
  const [selectedEndpointIdx, setSelectedEndpointIdx] = useState<number>(0);

  const validBlueprint = data && data.productOverview ? data : undefined;
  const showSection = (tab: Exclude<BlueprintTab, 'all'>) =>
    activeTab === 'all' || activeTab === tab;

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="mvp_prototyping"
        generatedAt={validBlueprint?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(validBlueprint)}
        onRun={onRun}
      />

      {!validBlueprint ? (
        <StageEmptyState
          agentKey="mvp_prototyping"
          isRunning={isRunning}
          onRun={() => onRun()}
        />
      ) : (
        <div className="space-y-4">
          {/* Unified Executive Blueprint Header & Section Tabs */}
          <div className="hero-indian-surface rounded-xl border border-stone-200 overflow-hidden shadow-xs">
            <div className="indian-accent-strip" />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-pink-700">
                    13-Part Interactive MVP Implementation Blueprint ·{' '}
                    {validBlueprint.estimatedTimeline.totalWeeks}-Week Delivery Plan
                  </div>
                  <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-stone-900">
                    {validBlueprint.productOverview.title}
                  </h2>
                  <p className="mt-1.5 text-sm text-stone-600 leading-relaxed max-w-4xl">
                    {validBlueprint.productOverview.mission}
                  </p>
                </div>
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3.5 py-2.5 shrink-0 lg:max-w-xs">
                  <div className="text-[11px] font-mono font-semibold text-amber-800">
                    Recommended Delivery Team
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-stone-900">
                    {validBlueprint.estimatedTimeline.recommendedTeam}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3.5 border-t border-stone-200 text-sm">
                <div>
                  <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-pink-700">
                    Core Hypothesis to Validate
                  </div>
                  <p className="mt-1 text-stone-700 leading-relaxed">
                    {validBlueprint.productOverview.coreHypothesis}
                  </p>
                </div>
                <div>
                  <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-green-700">
                    Target v1 Launch Scope
                  </div>
                  <p className="mt-1 text-stone-700 leading-relaxed">
                    {validBlueprint.productOverview.targetLaunchScope}
                  </p>
                </div>
              </div>

              {/* Interactive Segmented Section Switcher */}
              <div className="pt-1 flex flex-wrap items-center gap-1 p-1 bg-stone-100 border border-stone-200 rounded-lg w-fit">
                {(
                  [
                    { id: 'all', label: 'Complete Blueprint' },
                    { id: 'product', label: 'Features & Stack' },
                    { id: 'workflow', label: 'User Journey & Flow' },
                    { id: 'architecture', label: 'Frontend & Backend' },
                    { id: 'data_api', label: 'Database & APIs' },
                    { id: 'delivery', label: 'Roadmap, QA & Deploy' },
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

          {/* 1. Core Features & Technology Recommendations */}
          {showSection('product') && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-green-700" />
                    <h3 className="text-sm font-bold text-stone-900">
                      Core MVP Features &amp; Acceptance Criteria
                    </h3>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-stone-500">
                    {validBlueprint.coreFeatures.length} scoped features
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-stone-200 bg-stone-50/40 text-xs font-semibold text-stone-500">
                        <th className="py-2.5 px-5">Feature</th>
                        <th className="py-2.5 px-4">Priority</th>
                        <th className="py-2.5 px-4">User Value</th>
                        <th className="py-2.5 px-5">Acceptance Criteria</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {validBlueprint.coreFeatures.map((feat, idx) => (
                        <tr key={idx} className="hover:bg-amber-50/30 transition-colors">
                          <td className="py-3 px-5 font-bold text-stone-900 align-top">
                            {feat.name}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-pink-700 font-semibold whitespace-nowrap align-top">
                            {feat.priority}
                          </td>
                          <td className="py-3 px-4 text-stone-600 align-top">{feat.userValue}</td>
                          <td className="py-3 px-5 text-stone-600 align-top">
                            {feat.acceptanceCriteria}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60 flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-amber-700" />
                  <h3 className="text-sm font-bold text-stone-900">
                    Recommended Technology Stack
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-stone-200">
                  {validBlueprint.technologyRecommendations.map((rec, idx) => (
                    <div key={idx} className="p-4 border-b border-stone-200">
                      <div className="text-xs font-mono text-pink-700 font-semibold">
                        {rec.category}
                      </div>
                      <div className="mt-1 text-sm font-bold text-stone-900">
                        {rec.recommendedTool}
                      </div>
                      <p className="mt-1 text-xs text-stone-600 leading-relaxed">
                        {rec.whyRecommended}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. User Journey & Complete Application Workflow — Unified 2-Column Panel */}
          {showSection('workflow') && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Users className="w-4 h-4 text-amber-700" />
                  <h3 className="text-sm font-bold text-stone-900">End-to-End User Journey</h3>
                </div>
                <div className="divide-y divide-stone-100">
                  {validBlueprint.userJourney.map((step, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-stone-900">
                          <span className="font-mono text-amber-700 mr-1.5">0{idx + 1}.</span>
                          {step.stage}
                        </span>
                        <span className="text-xs font-mono text-green-700 font-semibold">
                          {step.successMetric}
                        </span>
                      </div>
                      <p className="text-xs text-stone-600">
                        <span className="font-semibold text-stone-800">User:</span>{' '}
                        {step.userAction}
                      </p>
                      <p className="text-xs text-stone-600">
                        <span className="font-semibold text-stone-800">System:</span>{' '}
                        {step.systemResponse}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 sm:p-5">
                <div className="flex items-center gap-2 mb-3">
                  <GitMerge className="w-4 h-4 text-pink-700" />
                  <h3 className="text-sm font-bold text-stone-900">
                    Complete Application Workflow
                  </h3>
                </div>
                <div className="divide-y divide-stone-100">
                  {validBlueprint.applicationWorkflow.map((wf) => (
                    <div key={wf.stepNumber} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-stone-900">
                          <span className="font-mono text-pink-700 mr-1.5">
                            0{wf.stepNumber}.
                          </span>
                          {wf.stepName}
                        </span>
                        <span className="text-xs font-mono text-stone-500">{wf.actor}</span>
                      </div>
                      <p className="text-xs text-stone-600">{wf.dataFlow}</p>
                      <p className="text-xs text-green-700 font-semibold">Outcome: {wf.outcome}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 3. Architecture Topology + Frontend & Backend Architecture */}
          {showSection('architecture') && (
            <div className="space-y-4">
              {/* Crisp Light Request Flow Architecture Strip */}
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-stone-200 bg-amber-50/60 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono font-semibold text-amber-800 uppercase tracking-wider">
                      Request Flow Architecture Topology
                    </div>
                    <h3 className="text-sm font-bold text-stone-900">
                      Client → API Gateway → Service Runtime → Persistent Data
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-stone-600">
                    {validBlueprint.frontendArchitecture.keyScreens.length} screens ·{' '}
                    {validBlueprint.apiEndpoints.length} APIs ·{' '}
                    {validBlueprint.databaseSchema.length} tables
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200">
                  {[
                    {
                      step: '01 Client UI',
                      title: validBlueprint.frontendArchitecture.framework,
                      sub: validBlueprint.frontendArchitecture.stateManagement,
                      accent: 'text-amber-700',
                    },
                    {
                      step: '02 API & Auth',
                      title: validBlueprint.backendArchitecture.runtimeAndFramework,
                      sub: validBlueprint.backendArchitecture.authenticationStrategy,
                      accent: 'text-pink-700',
                    },
                    {
                      step: '03 Async Workers',
                      title: validBlueprint.backendArchitecture.servicePattern,
                      sub: validBlueprint.backendArchitecture.asyncAndBackgroundJobs,
                      accent: 'text-green-700',
                    },
                    {
                      step: '04 Data & Cloud',
                      title: `${validBlueprint.databaseSchema.length} Core Entities`,
                      sub: validBlueprint.deploymentStrategy.hostingPlatform,
                      accent: 'text-amber-800',
                    },
                  ].map((node, i) => (
                    <div key={node.step} className="p-4 relative flex flex-col justify-between gap-1.5">
                      <div>
                        <div className={`text-[11px] font-mono font-bold ${node.accent}`}>
                          {node.step}
                        </div>
                        <div className="mt-1 text-sm font-bold text-stone-900 line-clamp-2">
                          {node.title}
                        </div>
                        <p className="mt-1 text-xs text-stone-600 line-clamp-2">{node.sub}</p>
                      </div>
                      {i < 3 && (
                        <ArrowRight className="hidden lg:block w-3.5 h-3.5 text-stone-400 absolute -right-2 top-1/2 -translate-y-1/2 bg-white rounded-full z-10" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                <div className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-pink-700" />
                    <h3 className="text-sm font-bold text-stone-900">Frontend Architecture</h3>
                  </div>
                  <div className="space-y-1.5 text-sm text-stone-600">
                    <p>
                      <span className="font-semibold text-stone-900">Framework:</span>{' '}
                      {validBlueprint.frontendArchitecture.framework}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">State Management:</span>{' '}
                      {validBlueprint.frontendArchitecture.stateManagement}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">Design System:</span>{' '}
                      {validBlueprint.frontendArchitecture.stylingSystem}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-stone-100">
                    <div className="text-xs font-bold text-stone-800 mb-2">
                      Key Application Screens
                    </div>
                    <div className="divide-y divide-stone-100">
                      {validBlueprint.frontendArchitecture.keyScreens.map((scr, idx) => (
                        <div key={idx} className="py-2 first:pt-0 last:pb-0 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-stone-900">{scr.screenName}</span>
                            <span className="font-mono text-pink-700">{scr.route}</span>
                          </div>
                          <p className="mt-0.5 text-stone-600">{scr.purpose}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100">
                    <div className="text-xs font-bold text-stone-800 mb-1.5">
                      Performance Standards
                    </div>
                    <ul className="space-y-1 text-xs text-stone-600">
                      {validBlueprint.frontendArchitecture.performanceConsiderations.map(
                        (p, idx) => (
                          <li key={idx}>• {p}</li>
                        ),
                      )}
                    </ul>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-green-700" />
                    <h3 className="text-sm font-bold text-stone-900">Backend Architecture</h3>
                  </div>
                  <div className="space-y-2 text-sm text-stone-600">
                    <p>
                      <span className="font-semibold text-stone-900">Runtime &amp; Framework:</span>{' '}
                      {validBlueprint.backendArchitecture.runtimeAndFramework}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">Service Pattern:</span>{' '}
                      {validBlueprint.backendArchitecture.servicePattern}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">
                        Authentication &amp; Access:
                      </span>{' '}
                      {validBlueprint.backendArchitecture.authenticationStrategy}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">
                        Async &amp; Background Jobs:
                      </span>{' '}
                      {validBlueprint.backendArchitecture.asyncAndBackgroundJobs}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-stone-100">
                    <div className="text-xs font-bold text-stone-800 mb-1.5">
                      Security &amp; Reliability Controls
                    </div>
                    <ul className="space-y-1.5 text-xs text-stone-600">
                      {validBlueprint.backendArchitecture.securityControls.map((ctrl, idx) => (
                        <li key={idx}>• {ctrl}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 4. Interactive Database Schema & API Contracts — Unified 2-Column Panel */}
          {showSection('data_api') && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-green-700" />
                    <h3 className="text-sm font-bold text-stone-900">
                      Interactive Database Schema
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-stone-500">Select a table</span>
                </div>

                {/* Interactive Table Selector */}
                <div className="flex flex-wrap gap-1.5">
                  {validBlueprint.databaseSchema.map((tbl, idx) => (
                    <button
                      key={tbl.tableName}
                      type="button"
                      onClick={() => setSelectedTableIdx(idx)}
                      className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md border transition-all ${
                        selectedTableIdx === idx
                          ? 'bg-pink-700 text-white border-pink-700'
                          : 'bg-stone-50 text-stone-700 border-stone-200 hover:border-pink-300'
                      }`}
                    >
                      {tbl.tableName}
                    </button>
                  ))}
                </div>

                {validBlueprint.databaseSchema[selectedTableIdx] && (
                  <div className="rounded-lg bg-[#FAF9F5] text-stone-900 p-4 space-y-2.5 border border-stone-200">
                    <div className="flex items-center justify-between gap-2 border-b border-stone-200 pb-2">
                      <span className="font-mono text-sm font-bold text-pink-800">
                        {validBlueprint.databaseSchema[selectedTableIdx].tableName}
                      </span>
                      <span className="font-mono text-xs font-semibold text-green-700">
                        PK: {validBlueprint.databaseSchema[selectedTableIdx].primaryKey}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600">
                      {validBlueprint.databaseSchema[selectedTableIdx].description}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-xs">
                      {validBlueprint.databaseSchema[selectedTableIdx].keyColumns.map((col, cI) => (
                        <div
                          key={cI}
                          className="px-2.5 py-1.5 rounded bg-white border border-stone-200 text-stone-800"
                        >
                          {col}
                        </div>
                      ))}
                    </div>
                    <div className="pt-2 border-t border-stone-200 text-xs text-amber-900">
                      <span className="font-semibold">Relations:</span>{' '}
                      {validBlueprint.databaseSchema[selectedTableIdx].relationships}
                    </div>
                  </div>
                )}

                <div className="divide-y divide-stone-100">
                  {validBlueprint.databaseSchema.map((tbl, idx) => (
                    <div key={idx} className="py-2 flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-green-800">
                        {tbl.tableName}
                      </span>
                      <span className="text-stone-500 truncate max-w-[240px]">
                        {tbl.relationships}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-pink-700" />
                    <h3 className="text-sm font-bold text-stone-900">
                      Interactive API Endpoint Contracts
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-stone-500">
                    {validBlueprint.apiEndpoints.length} routes
                  </span>
                </div>

                <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg overflow-hidden">
                  {validBlueprint.apiEndpoints.map((ep, idx) => {
                    const isOpen = selectedEndpointIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedEndpointIdx(idx)}
                        className={`w-full text-left p-3 transition-colors ${
                          isOpen ? 'bg-pink-50/60' : 'bg-white hover:bg-stone-50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                          <span
                            className={`px-2 py-0.5 rounded font-bold border ${methodColor(ep.method)}`}
                          >
                            {ep.method}
                          </span>
                          <span className="font-semibold text-stone-900">{ep.path}</span>
                          <span className="text-stone-400">· {ep.auth}</span>
                        </div>
                        <p className="mt-1 text-xs text-stone-700">{ep.purpose}</p>
                        {isOpen && (
                          <div className="mt-2 pt-2 border-t border-pink-200/70 text-xs font-mono text-pink-950">
                            Payload &amp; Response: {ep.payloadSummary}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 5. Development Roadmap, Timeline Bar, Testing & Deployment */}
          {showSection('delivery') && (
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Map className="w-4 h-4 text-amber-700" />
                    <h3 className="text-sm font-bold text-stone-900">
                      Development Roadmap &amp; Visual Timeline
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-pink-700 font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    {validBlueprint.estimatedTimeline.totalWeeks} Weeks Total
                  </span>
                </div>

                {/* Visual Gantt-Style Timeline Bars */}
                <div className="p-4 sm:p-5 bg-[#FAF9F5]/80 border-b border-stone-200 space-y-2">
                  {validBlueprint.developmentRoadmap.map((phase, idx) => {
                    const count = Math.max(1, validBlueprint.developmentRoadmap.length);
                    const leftPct = Math.round((idx / count) * 100);
                    const widthPct = Math.max(18, Math.round(100 / count));
                    const barColor = BAR_COLORS[idx % BAR_COLORS.length];
                    return (
                      <div key={idx} className="grid grid-cols-12 items-center gap-3 text-xs">
                        <div className="col-span-4 sm:col-span-3 font-semibold text-stone-800 truncate">
                          {phase.sprintOrPhase}
                        </div>
                        <div className="col-span-8 sm:col-span-9 h-6 bg-stone-200/70 rounded-md relative overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: 1 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.35, delay: idx * 0.06 }}
                            style={{
                              left: `${leftPct}%`,
                              width: `${Math.min(100 - leftPct, widthPct)}%`,
                              transformOrigin: 'left',
                            }}
                            className={`absolute inset-y-0.5 rounded ${barColor} flex items-center px-2 text-[10px] font-mono text-white font-semibold truncate`}
                          >
                            {phase.timeframe}
                          </motion.div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                  {validBlueprint.developmentRoadmap.map((phase, idx) => (
                    <div key={idx} className="p-4">
                      <div className="text-xs font-mono text-pink-700 font-semibold">
                        {phase.timeframe}
                      </div>
                      <div className="mt-1 text-sm font-bold text-stone-900">
                        {phase.sprintOrPhase}
                      </div>
                      <div className="mt-0.5 text-xs text-stone-500">{phase.focusArea}</div>
                      <ul className="mt-2.5 space-y-1 text-xs text-stone-600">
                        {phase.keyDeliverables.map((d, i) => (
                          <li key={i}>• {d}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>

                <div className="px-5 py-3 bg-stone-50/70 border-t border-stone-200 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-stone-600">
                  <div>
                    <span className="font-semibold text-stone-900">Timeline Assumptions: </span>
                    {validBlueprint.estimatedTimeline.assumptions}
                  </div>
                  <div>
                    <span className="font-semibold text-stone-900">Critical Path Risks: </span>
                    {validBlueprint.estimatedTimeline.criticalPathRisks.join(' · ')}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                <div className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-green-700" />
                    <h3 className="text-sm font-bold text-stone-900">Testing Strategy</h3>
                  </div>
                  <div className="space-y-2 text-sm text-stone-600">
                    <p>
                      <span className="font-semibold text-stone-900">Unit Testing:</span>{' '}
                      {validBlueprint.testingStrategy.unitTesting}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">Integration Testing:</span>{' '}
                      {validBlueprint.testingStrategy.integrationTesting}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">End-to-End Testing:</span>{' '}
                      {validBlueprint.testingStrategy.endToEndTesting}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">
                        AI &amp; Output Validation:
                      </span>{' '}
                      {validBlueprint.testingStrategy.aiAndQualityValidation}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">
                        Security &amp; Load Testing:
                      </span>{' '}
                      {validBlueprint.testingStrategy.securityAndLoadTesting}
                    </p>
                  </div>
                </div>

                <div className="p-4 sm:p-5 space-y-2.5">
                  <div className="flex items-center gap-2">
                    <Rocket className="w-4 h-4 text-pink-700" />
                    <h3 className="text-sm font-bold text-stone-900">Deployment Strategy</h3>
                  </div>
                  <div className="space-y-2 text-sm text-stone-600">
                    <p>
                      <span className="font-semibold text-stone-900">Hosting Platform:</span>{' '}
                      {validBlueprint.deploymentStrategy.hostingPlatform}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">CI/CD Pipeline:</span>{' '}
                      {validBlueprint.deploymentStrategy.ciCdPipeline}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">Environments:</span>{' '}
                      {validBlueprint.deploymentStrategy.environments.join(' → ')}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">Observability:</span>{' '}
                      {validBlueprint.deploymentStrategy.monitoringAndObservability}
                    </p>
                    <p>
                      <span className="font-semibold text-stone-900">
                        Rollback &amp; Scaling:
                      </span>{' '}
                      {validBlueprint.deploymentStrategy.rollbackAndScalingPlan}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
