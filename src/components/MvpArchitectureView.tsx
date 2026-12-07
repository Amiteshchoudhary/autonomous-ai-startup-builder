import { Check, Copy, Flag } from 'lucide-react';
import { useState } from 'react';
import type { MvpArchitectureOutput } from '../../shared/types';
import { StageEmptyState, StageHeader } from './StageHeader';

interface MvpArchitectureViewProps {
  data?: MvpArchitectureOutput;
  isRunning: boolean;
  error?: string | null;
  onRun: (directive?: string) => void;
}

const LAYER_META = [
  { id: 'Client', header: 'text-amber-800 bg-amber-50 border-amber-200', selected: 'bg-amber-500 text-white border-amber-600' },
  { id: 'API', header: 'text-pink-800 bg-pink-50 border-pink-200', selected: 'bg-pink-700 text-white border-pink-800' },
  { id: 'AI', header: 'text-green-800 bg-green-50 border-green-200', selected: 'bg-green-700 text-white border-green-800' },
  { id: 'Data', header: 'text-amber-900 bg-yellow-50 border-yellow-200', selected: 'bg-amber-600 text-white border-amber-700' },
  { id: 'External', header: 'text-rose-800 bg-rose-50 border-rose-200', selected: 'bg-rose-600 text-white border-rose-700' },
] as const;

export function MvpArchitectureView({
  data,
  isRunning,
  error,
  onRun,
}: MvpArchitectureViewProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [copiedMermaid, setCopiedMermaid] = useState(false);

  const handleCopyMermaid = async () => {
    if (!data?.mermaidDiagram) return;
    await navigator.clipboard.writeText(data.mermaidDiagram);
    setCopiedMermaid(true);
    setTimeout(() => setCopiedMermaid(false), 1800);
  };

  const selectedNode = data?.diagramNodes.find((n) => n.id === selectedNodeId) || null;
  const connectedEdges = data?.diagramEdges.filter(
    (e) => e.from === selectedNodeId || e.to === selectedNodeId,
  );

  return (
    <div className="space-y-4">
      <StageHeader
        agentKey="mvp_architecture"
        generatedAt={data?.generatedAt}
        isRunning={isRunning}
        error={error}
        hasData={Boolean(data)}
        onRun={onRun}
      />

      {!data ? (
        <StageEmptyState
          agentKey="mvp_architecture"
          isRunning={isRunning}
          onRun={() => onRun()}
        />
      ) : (
        <div className="space-y-4">
          {/* Unified Architecture Summary + Interactive 5-Layer Topology */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="indian-accent-strip" />
            <div className="p-4 sm:p-5 border-b border-stone-200 flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-pink-700">
                  Interactive 5-Layer System Topology
                </div>
                <h2 className="mt-0.5 text-base font-bold text-stone-900">
                  System Architecture Blueprint
                </h2>
                <p className="mt-1.5 text-sm text-stone-600 leading-relaxed max-w-4xl">
                  {data.architectureSummary}
                </p>
              </div>
              {data.mermaidDiagram && (
                <button
                  type="button"
                  onClick={handleCopyMermaid}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0"
                >
                  {copiedMermaid ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-green-700" />
                      Copied Mermaid Source
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-amber-700" />
                      Copy Mermaid Diagram
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="p-4 sm:p-5 bg-[#FAF9F5]/70 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                {LAYER_META.map((layer) => {
                  const nodes = data.diagramNodes.filter((n) => n.layer === layer.id);
                  return (
                    <div
                      key={layer.id}
                      className="rounded-lg bg-white border border-stone-200 overflow-hidden flex flex-col"
                    >
                      <div
                        className={`text-xs font-mono font-bold px-3 py-2 border-b ${layer.header}`}
                      >
                        {layer.id} Layer
                      </div>
                      <div className="p-2.5 space-y-2 flex-1">
                        {nodes.length === 0 ? (
                          <div className="text-xs text-stone-400 italic py-2 px-1">
                            No components
                          </div>
                        ) : (
                          nodes.map((node) => {
                            const isSelected = selectedNodeId === node.id;
                            return (
                              <button
                                key={node.id}
                                type="button"
                                onClick={() => setSelectedNodeId(isSelected ? null : node.id)}
                                className={`w-full text-left p-2.5 rounded-lg border transition-all ${
                                  isSelected
                                    ? `${layer.selected} shadow-xs`
                                    : 'bg-stone-50/70 text-stone-900 border-stone-200 hover:border-pink-300 hover:bg-pink-50/30'
                                }`}
                              >
                                <div className="text-xs font-bold">{node.label}</div>
                                <div
                                  className={`mt-1 text-[11px] leading-snug ${
                                    isSelected ? 'text-white/90' : 'text-stone-600'
                                  }`}
                                >
                                  {node.description}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-stone-200">
                <div className="text-xs font-mono font-semibold text-stone-600 mb-2">
                  {selectedNode
                    ? `Active Flows Connected to ${selectedNode.label}`
                    : 'Primary Request & Data Flows (Click any node above to filter)'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs font-mono">
                  {(selectedNode ? connectedEdges || [] : data.diagramEdges).map((edge, idx) => (
                    <div
                      key={idx}
                      className="px-3 py-2 rounded-lg bg-white border border-stone-200 text-stone-700"
                    >
                      <span className="font-bold text-stone-900">{edge.from}</span>
                      <span className="mx-1.5 text-pink-700">→</span>
                      <span className="font-bold text-stone-900">{edge.to}</span>
                      <div className="text-[11px] text-stone-500 font-sans mt-0.5">
                        {edge.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Recommended Tech Stack */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60">
              <h3 className="text-sm font-bold text-stone-900">
                Recommended Technology Stack &amp; Trade-Offs
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-stone-200 bg-stone-50/40 text-xs font-semibold text-stone-500">
                    <th className="py-2.5 px-5">Layer</th>
                    <th className="py-2.5 px-4">Selected Technology</th>
                    <th className="py-2.5 px-4">Why Chosen</th>
                    <th className="py-2.5 px-5">Alternatives Considered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {data.techStack.map((item, idx) => (
                    <tr key={idx} className="hover:bg-amber-50/30 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-pink-700 font-semibold whitespace-nowrap">
                        {item.layer}
                      </td>
                      <td className="py-3 px-4 font-bold text-stone-900">{item.technology}</td>
                      <td className="py-3 px-4 text-stone-600">{item.rationale}</td>
                      <td className="py-3 px-5 text-stone-500 text-xs">
                        {item.alternativesConsidered}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Unified 2-Column Database Schema + API Requirements */}
          <div className="bg-white border border-stone-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
            <div className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-stone-900">Database Architecture</h3>
              <div className="mt-3 space-y-4">
                {data.databaseSchema.map((tbl, idx) => (
                  <div
                    key={idx}
                    className="pt-3 first:pt-0 border-t first:border-t-0 border-stone-100"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-green-800">
                        {tbl.tableName}
                      </span>
                      <span className="text-xs text-stone-500">{tbl.purpose}</span>
                    </div>
                    <div className="mt-1.5 space-y-1 font-mono text-xs">
                      {tbl.columns.map((col, cIdx) => (
                        <div
                          key={cIdx}
                          className="flex items-center justify-between py-1 border-b border-stone-100 text-stone-700"
                        >
                          <span>{col.name}</span>
                          <span className="text-stone-500">
                            {col.type} {col.constraints ? `· ${col.constraints}` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 sm:p-5">
              <h3 className="text-sm font-bold text-stone-900">API Requirements</h3>
              <div className="mt-3 divide-y divide-stone-100">
                {data.apiSpecifications.map((api, idx) => (
                  <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span className="font-bold text-pink-700">{api.method}</span>
                      <span className="text-stone-900 font-semibold">{api.path}</span>
                      <span className="text-stone-400">
                        · {api.authRequired ? 'Auth Required' : 'Public'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600">{api.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Implementation Milestones — Unified Hairline Strip */}
          {data.implementationMilestones && data.implementationMilestones.length > 0 && (
            <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3 border-b border-stone-200 bg-stone-50/60 flex items-center gap-2">
                <Flag className="w-4 h-4 text-amber-700" />
                <h3 className="text-sm font-bold text-stone-900">Implementation Milestones</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
                {data.implementationMilestones.map((m, idx) => (
                  <div key={idx} className="p-4 flex flex-col justify-between gap-2.5">
                    <div>
                      <div className="text-xs font-mono text-pink-700 font-semibold">
                        {m.durationWeeks}
                      </div>
                      <div className="mt-1 text-sm font-bold text-stone-900">{m.phase}</div>
                      <ul className="mt-2 space-y-1 text-xs text-stone-600">
                        {m.deliverables.map((d, i) => (
                          <li key={i}>• {d}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="pt-2 border-t border-stone-100 text-[11px] text-stone-500">
                      <span className="font-semibold text-stone-700">Exit Criteria: </span>
                      {m.exitCriteria}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
