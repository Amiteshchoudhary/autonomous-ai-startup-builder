import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  GitFork,
  Loader2,
  Play,
  RotateCcw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useMemo, useState } from 'react';
import type { AgentExecutionLog, AgentKey, StartupStateSnapshot } from '../../shared/types';
import { AGENT_METADATA, AGENT_PIPELINE_ORDER } from '../../shared/types';
import { AGENT_VISUAL_THEMES } from './MotionPrimitives';

interface WorkflowVisualizerProps {
  snapshot: StartupStateSnapshot;
  runningAgents: AgentKey[];
  errorAgents: Partial<Record<AgentKey, string>>;
  discoveries: Partial<Record<AgentKey, string>>;
  logs?: AgentExecutionLog[];
  onSelectAgent: (agentKey: AgentKey) => void;
  onRunAgent?: (agentKey: AgentKey) => void;
  disabled?: boolean;
}

function isStageComplete(key: AgentKey, snapshot: StartupStateSnapshot): boolean {
  const val = snapshot[key];
  if (!val) return false;
  if (key === 'mvp_prototyping' && !(val as { productOverview?: unknown }).productOverview) {
    return false;
  }
  return true;
}

export function WorkflowVisualizer({
  snapshot,
  runningAgents,
  errorAgents,
  discoveries,
  logs = [],
  onSelectAgent,
  onRunAgent,
  disabled,
}: WorkflowVisualizerProps) {
  const runningSet = useMemo(() => new Set(runningAgents), [runningAgents]);
  const completedCount = AGENT_PIPELINE_ORDER.filter((k) => isStageComplete(k, snapshot)).length;

  const [runStartTimes, setRunStartTimes] = useState<Partial<Record<AgentKey, number>>>({});
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setRunStartTimes((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const k of runningAgents) {
        if (!next[k]) {
          next[k] = Date.now();
          changed = true;
        }
      }
      for (const k of Object.keys(next) as AgentKey[]) {
        if (!runningSet.has(k)) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [runningAgents, runningSet]);

  useEffect(() => {
    if (runningAgents.length === 0) return;
    const id = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(id);
  }, [runningAgents.length]);

  const lastDurationByAgent = useMemo(() => {
    const map: Partial<Record<AgentKey, number>> = {};
    for (const log of logs) {
      if (log.status === 'completed' && log.durationMs && map[log.agentKey] === undefined) {
        map[log.agentKey] = log.durationMs;
      }
    }
    return map;
  }, [logs]);

  const anyActive = runningAgents.length > 0;
  const pct = Math.round((completedCount / AGENT_PIPELINE_ORDER.length) * 100);

  return (
    <section className="premium-card rounded-2xl overflow-hidden">
      {/* Compact Header Strip */}
      <div className="px-5 py-4 border-b border-stone-200/90 bg-gradient-to-r from-[#FAF8F2] via-white to-[#FDF2F8]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="text-base sm:text-lg font-bold text-stone-900">
            8-Agent Autonomous LangGraph Pipeline
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-pink-800 bg-pink-50 border border-pink-200/80 px-2.5 py-0.5 rounded-md font-semibold">
            <GitFork className="w-3.5 h-3.5 text-pink-700" />
            Parallel Research Fan-Out (02 &amp; 03)
          </span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="text-xs font-mono tabular-nums font-semibold text-stone-700">
            {completedCount}/8 complete ({pct}%)
          </span>
          <div className="w-32 h-2 bg-stone-200/80 rounded-full overflow-hidden">
            <motion.div
              className="h-full indian-accent-strip rounded-full"
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        </div>
      </div>

      {/* Crisp Light-Surface Dependency Topology Rail */}
      <div className="hidden md:block border-b border-stone-200/90 bg-[#FCFBF8] indian-jali-bg px-5 py-3">
        <svg
          viewBox="0 0 880 70"
          className="w-full h-16"
          aria-label="Live LangGraph dependency graph"
        >
          <defs>
            <linearGradient id="indianPipeEnergy" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#EAB308" />
              <stop offset="50%" stopColor="#DB2777" />
              <stop offset="100%" stopColor="#16A34A" />
            </linearGradient>
          </defs>

          <path
            d="M 55 34 C 105 34, 120 16, 185 16 C 250 16, 265 34, 315 34 L 825 34"
            fill="none"
            stroke="#E5E0D5"
            strokeWidth="2.2"
          />
          <path
            d="M 55 34 C 105 34, 120 52, 185 52 C 250 52, 265 34, 315 34"
            fill="none"
            stroke="#E5E0D5"
            strokeWidth="2.2"
          />

          {(anyActive || completedCount > 0) && (
            <>
              <path
                d="M 55 34 C 105 34, 120 16, 185 16 C 250 16, 265 34, 315 34 L 825 34"
                fill="none"
                stroke="url(#indianPipeEnergy)"
                strokeWidth={anyActive ? '2.6' : '2.2'}
                opacity={anyActive ? 0.95 : 0.78}
                className={anyActive ? 'animate-energy-line' : ''}
              />
              <path
                d="M 55 34 C 105 34, 120 52, 185 52 C 250 52, 265 34, 315 34"
                fill="none"
                stroke="url(#indianPipeEnergy)"
                strokeWidth={anyActive ? '2.6' : '2.2'}
                opacity={anyActive ? 0.95 : 0.78}
                className={anyActive ? 'animate-energy-line' : ''}
              />
            </>
          )}

          {[
            { key: 'idea_expansion' as AgentKey, x: 55, y: 34, label: '01 Idea' },
            { key: 'market_research' as AgentKey, x: 185, y: 16, label: '02 Market' },
            { key: 'competitor_analysis' as AgentKey, x: 185, y: 52, label: '03 Rivals' },
            { key: 'feasibility_analysis' as AgentKey, x: 315, y: 34, label: '04 Feasibility' },
            { key: 'mvp_architecture' as AgentKey, x: 445, y: 34, label: '05 Arch' },
            { key: 'mvp_prototyping' as AgentKey, x: 575, y: 34, label: '06 Blueprint' },
            { key: 'pitch_deck' as AgentKey, x: 700, y: 34, label: '07 Deck' },
            { key: 'investor_feedback' as AgentKey, x: 825, y: 34, label: '08 Investor' },
          ].map((node) => {
            const running = runningSet.has(node.key);
            const done = isStageComplete(node.key, snapshot);
            const err = Boolean(errorAgents[node.key]);
            const theme = AGENT_VISUAL_THEMES[node.key];
            const fill = err
              ? '#E11D48'
              : running
                ? '#EAB308'
                : done
                  ? '#16A34A'
                  : '#FFFFFF';

            return (
              <g
                key={node.key}
                onClick={() => onSelectAgent(node.key)}
                className="cursor-pointer"
              >
                {running && (
                  <circle cx={node.x} cy={node.y} r="14" fill="#FDE047" opacity="0.5" />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={running ? 8.5 : 7.5}
                  fill={fill}
                  stroke={
                    err ? '#BE123C' : running ? '#CA8A04' : done ? '#15803D' : theme.hexPrimary
                  }
                  strokeWidth="2.2"
                />
                <text
                  x={node.x}
                  y={node.y === 16 ? 8 : node.y === 52 ? 67 : 57}
                  textAnchor="middle"
                  fill={running ? '#854D0E' : done ? '#166534' : '#44403C'}
                  fontSize="10"
                  fontWeight={running || done ? '700' : '600'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Unified Hairline-Divided 2-Column Agent Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y divide-stone-200/90">
        {AGENT_PIPELINE_ORDER.map((key, idx) => {
          const meta = AGENT_METADATA[key];
          const theme = AGENT_VISUAL_THEMES[key];
          const Icon = theme.icon;
          const isCompleted = isStageComplete(key, snapshot);
          const isRunning = runningSet.has(key);
          const errMsg = errorAgents[key];
          const discovery = discoveries[key];

          const liveElapsedSec =
            isRunning && runStartTimes[key]
              ? ((nowMs - runStartTimes[key]!) / 1000).toFixed(1)
              : null;
          const savedDurationSec =
            lastDurationByAgent[key] !== undefined
              ? (lastDurationByAgent[key]! / 1000).toFixed(1)
              : null;

          return (
            <div
              key={key}
              className={`px-5 py-4 flex flex-col justify-between gap-3 transition-colors lg:odd:border-r lg:border-stone-200/90 ${
                isRunning
                  ? 'bg-amber-50/80'
                  : errMsg
                    ? 'bg-rose-50/60'
                    : isCompleted
                      ? 'bg-white hover:bg-green-50/30'
                      : 'bg-white hover:bg-amber-50/35'
              }`}
            >
              {/* Row Top: Icon + Title + Status + Run Control */}
              <div className="flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => onSelectAgent(key)}
                  className="flex items-start gap-3.5 text-left min-w-0 flex-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-600 rounded-md"
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${
                      isRunning
                        ? 'bg-amber-100 text-amber-900 border-amber-300'
                        : errMsg
                          ? 'bg-rose-100 text-rose-700 border-rose-200'
                          : `${theme.iconBg} ${theme.iconColor} border-black/5 shadow-2xs`
                    }`}
                  >
                    {isRunning ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Icon className="w-4 h-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-stone-500">
                      <span className="font-bold text-stone-700">0{idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          isRunning
                            ? 'text-amber-800 font-semibold'
                            : errMsg
                              ? 'text-rose-700 font-semibold'
                              : isCompleted
                                ? 'text-green-700 font-semibold'
                                : 'text-stone-500'
                        }
                      >
                        {isRunning
                          ? 'Running'
                          : errMsg
                            ? 'Failed'
                            : isCompleted
                              ? 'Completed'
                              : 'Ready to Run'}
                      </span>
                      {meta.parallelGroup && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-pink-700 font-semibold">Parallel</span>
                        </>
                      )}
                    </div>
                    <div className="mt-0.5 text-[15px] font-bold text-stone-900 truncate">
                      {meta.shortName}
                    </div>
                    <p
                      className={`mt-0.5 text-xs line-clamp-1 ${
                        errMsg
                          ? 'text-rose-700'
                          : isRunning
                            ? 'text-amber-900 font-medium'
                            : 'text-stone-600'
                      }`}
                    >
                      {errMsg
                        ? errMsg
                        : isRunning
                          ? `Running via ${meta.toolsUsed.join(' & ')}...`
                          : discovery || meta.toolsUsed.join(' · ')}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-2 shrink-0">
                  {onRunAgent && (
                    <button
                      type="button"
                      disabled={disabled || isRunning}
                      onClick={() => onRunAgent(key)}
                      title={
                        errMsg
                          ? `Retry ${meta.shortName}`
                          : isCompleted
                            ? `Re-run ${meta.shortName}`
                            : `Run ${meta.shortName}`
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-40 transition-colors whitespace-nowrap ${
                        errMsg
                          ? 'text-rose-800 bg-rose-50 border-rose-200 hover:bg-rose-100'
                          : isCompleted
                            ? 'text-stone-700 bg-stone-50 border-stone-200 hover:border-amber-300 hover:bg-amber-50'
                            : 'text-amber-950 bg-amber-50 border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      {errMsg || isCompleted ? (
                        <RotateCcw className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3 fill-current" />
                      )}
                      <span className="hidden sm:inline">
                        {errMsg ? 'Retry' : isCompleted ? 'Re-run' : 'Run'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onSelectAgent(key)}
                    className="inline-flex items-center px-2 py-1.5 rounded-lg text-xs font-semibold text-pink-700 hover:text-pink-900 hover:bg-pink-50 transition-colors whitespace-nowrap"
                  >
                    Inspect
                    <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                  </button>
                </div>
              </div>

              {/* Compact Bottom Progress + Timing Row */}
              <div className="flex items-center gap-3">
                <div className="flex-1 h-1.5 rounded-full bg-stone-100 overflow-hidden relative">
                  {isRunning ? (
                    <div className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-amber-400 via-pink-500 to-green-500 animate-progress-shimmer" />
                  ) : errMsg ? (
                    <div className="h-full w-full bg-rose-400 rounded-full" />
                  ) : isCompleted ? (
                    <div className="h-full w-full bg-gradient-to-r from-green-500 to-green-600 rounded-full" />
                  ) : (
                    <div className="h-full w-0" />
                  )}
                </div>

                {errMsg && onRunAgent ? (
                  <button
                    type="button"
                    disabled={disabled || isRunning}
                    onClick={() => onRunAgent(key)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:text-rose-900 whitespace-nowrap"
                  >
                    <AlertCircle className="w-3 h-3" />
                    Retry
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-stone-500 shrink-0">
                    {isRunning ? (
                      <>
                        <Clock className="w-3 h-3 text-amber-700" />
                        <span className="text-amber-800 font-semibold">
                          {liveElapsedSec || '0.0'}s
                        </span>
                      </>
                    ) : isCompleted ? (
                      <>
                        <CheckCircle2 className="w-3 h-3 text-green-600" />
                        <span className="text-green-700 font-semibold">
                          {savedDurationSec ? `${savedDurationSec}s` : 'Ready'}
                        </span>
                      </>
                    ) : (
                      <span className="text-stone-400">Standby</span>
                    )}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
