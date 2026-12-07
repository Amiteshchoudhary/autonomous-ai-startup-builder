import { AlertTriangle, Loader2, Play, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import type { AgentKey } from '../../shared/types';
import { AGENT_METADATA } from '../../shared/types';
import { AGENT_VISUAL_THEMES } from './MotionPrimitives';

interface StageHeaderProps {
  agentKey: AgentKey;
  generatedAt?: string;
  isRunning: boolean;
  error?: string | null;
  hasData: boolean;
  onRun: (customInstruction?: string) => void;
  extraActions?: React.ReactNode;
}

export function StageHeader({
  agentKey,
  generatedAt,
  isRunning,
  error,
  hasData,
  onRun,
  extraActions,
}: StageHeaderProps) {
  const meta = AGENT_METADATA[agentKey];
  const theme = AGENT_VISUAL_THEMES[agentKey];
  const Icon = theme.icon;
  const [showPrompt, setShowPrompt] = useState(false);
  const [instruction, setInstruction] = useState('');

  const handleTrigger = () => {
    const trimmed = instruction.trim();
    onRun(trimmed || undefined);
    setInstruction('');
    setShowPrompt(false);
  };

  return (
    <div className="space-y-3">
      <div className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="h-[3px] w-full indian-accent-strip" />
        <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${theme.iconBg} ${theme.iconColor}`}
            >
              {isRunning ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Icon className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 font-mono">
                <span className={`font-semibold ${theme.textAccent}`}>Agent 0{meta.index}</span>
                <span aria-hidden="true">·</span>
                <span>{meta.toolsUsed.join(' / ')}</span>
                {generatedAt && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      Updated{' '}
                      {new Date(generatedAt).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </>
                )}
              </div>
              <h1 className="mt-0.5 text-xl font-bold tracking-tight text-stone-900">
                {meta.name}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-stone-600 max-w-3xl">
                {meta.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {extraActions}
            <button
              type="button"
              disabled={isRunning}
              onClick={() => setShowPrompt((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-amber-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-amber-700" />
              Steer Stage
            </button>
            <button
              type="button"
              disabled={isRunning}
              onClick={() => onRun()}
              className="btn-primary-gradient inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {isRunning ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Running Agent...
                </>
              ) : hasData ? (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  Regenerate Stage
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Run {meta.shortName}
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      <AnimatePresence>
        {showPrompt && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="bg-amber-50/70 border border-amber-200 rounded-xl p-4"
          >
            <label className="block text-xs font-semibold text-stone-800 mb-1.5">
              Optional steering instructions for {meta.name}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={instruction}
                onChange={(e) => setInstruction(e.target.value)}
                placeholder="e.g., Focus more on Indian SMB pricing tiers and lower initial cloud spend..."
                className="flex-1 px-3 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-pink-600"
              />
              <button
                type="button"
                disabled={isRunning}
                onClick={handleTrigger}
                className="btn-primary-gradient px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                Run with Directive
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900">
          <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold">Agent execution encountered an error</p>
            <p className="text-xs text-rose-800 mt-0.5 break-words">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => onRun()}
            disabled={isRunning}
            className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-white border border-rose-300 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}

export function StageEmptyState({
  agentKey,
  isRunning,
  onRun,
}: {
  agentKey: AgentKey;
  isRunning: boolean;
  onRun: () => void;
}) {
  const meta = AGENT_METADATA[agentKey];
  const theme = AGENT_VISUAL_THEMES[agentKey];
  const Icon = theme.icon;

  if (isRunning) {
    return (
      <div className="bg-white border border-amber-300 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${theme.iconBg} ${theme.iconColor}`}
          >
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
          <div>
            <p className="text-sm font-bold text-stone-900">
              {meta.name} is actively reasoning...
            </p>
            <p className="text-xs text-stone-500">
              Live tools active: {meta.toolsUsed.join(' · ')}
            </p>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-stone-100 overflow-hidden relative">
          <div className="absolute inset-y-0 w-1/2 rounded-full indian-accent-strip animate-progress-shimmer" />
        </div>

        <div className="space-y-2.5 animate-pulse">
          <div className="h-3.5 bg-amber-100 rounded w-1/3" />
          <div className="h-3 bg-stone-100 rounded w-5/6" />
          <div className="h-3 bg-stone-100 rounded w-2/3" />
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white border border-stone-200 rounded-xl p-8 text-center">
      <div
        className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto ${theme.iconBg} ${theme.iconColor}`}
      >
        <Icon className="w-6 h-6" />
      </div>
      <h3 className="mt-3 text-base font-bold text-stone-900">
        {meta.shortName} has not been generated yet
      </h3>
      <p className="mt-1.5 text-sm text-stone-600 max-w-lg mx-auto leading-relaxed">
        {meta.description} Run this individual agent right now or execute the full 8-agent pipeline
        from the top bar.
      </p>
      <div className="mt-5">
        <button
          type="button"
          onClick={onRun}
          className="btn-primary-gradient inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white rounded-lg"
        >
          <Play className="w-4 h-4 fill-current" />
          Run {meta.name}
        </button>
      </div>
    </div>
  );
}
