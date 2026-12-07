import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AgentExecutionLog,
  AgentKey,
  StartupStateSnapshot,
} from '../../shared/types.ts';
import { AGENT_METADATA, AGENT_PIPELINE_ORDER } from '../../shared/types.ts';
import { addAgentLog, saveVersionState, updateAgentLog } from '../db.ts';
import {
  runCompetitorAnalysisAgent,
  runFeasibilityAnalysisAgent,
  runIdeaExpansionAgent,
  runInvestorFeedbackAgent,
  runMarketResearchAgent,
  runMvpArchitectureAgent,
  runMvpBlueprintAgent,
  runPitchDeckAgent,
} from './nodes.ts';

export type AgentProgressEvent =
  | {
      type: 'stage_start';
      agentKey: AgentKey;
      agentName: string;
      parallelGroup?: string;
      completedSoFar: number;
      totalSteps: number;
      log?: AgentExecutionLog;
      timestamp: string;
    }
  | {
      type: 'stage_complete';
      agentKey: AgentKey;
      agentName: string;
      durationMs: number;
      discoverySummary: string;
      output: unknown;
      completedSoFar: number;
      totalSteps: number;
      log?: AgentExecutionLog;
      timestamp: string;
    }
  | {
      type: 'stage_error';
      agentKey: AgentKey;
      agentName: string;
      error: string;
      log?: AgentExecutionLog;
      timestamp: string;
    }
  | {
      type: 'pipeline_complete';
      versionNumber: number;
      completedAgents: AgentKey[];
      failedAgents: AgentKey[];
      timestamp: string;
    };

const StartupGraphAnnotation = Annotation.Root({
  projectId: Annotation<string>(),
  versionNumber: Annotation<number>(),
  startupTitle: Annotation<string>(),
  rawIdea: Annotation<string>(),
  targetIndustry: Annotation<string>(),
  targetAudience: Annotation<string>(),
  geographicMarket: Annotation<string>(),
  businessModel: Annotation<string>(),
  budgetTier: Annotation<string>(),
  preferredTechStack: Annotation<string>(),
  revisionFeedback: Annotation<string | undefined>(),
  snapshot: Annotation<StartupStateSnapshot>({
    reducer: (prev, next) => ({ ...prev, ...next }),
    default: () => ({}),
  }),
  executedAgents: Annotation<AgentKey[]>({
    reducer: (prev, next) => Array.from(new Set([...prev, ...next])),
    default: () => [],
  }),
  failedAgents: Annotation<AgentKey[]>({
    reducer: (prev, next) => Array.from(new Set([...prev, ...next])),
    default: () => [],
  }),
});

type GraphState = typeof StartupGraphAnnotation.State;

function summarizeDiscovery(agentKey: AgentKey, output: unknown): string {
  if (!output || typeof output !== 'object') return 'Completed.';
  switch (agentKey) {
    case 'idea_expansion': {
      const o = output as StartupStateSnapshot['idea_expansion'];
      return o
        ? `Named "${o.startupName}" · ${o.targetCustomers?.length || 0} personas · ${o.innovativeFeatures?.length || 0} core features`
        : 'Idea expanded.';
    }
    case 'market_research': {
      const o = output as StartupStateSnapshot['market_research'];
      return o
        ? `${o.verifiedSources?.length || 0} web sources · ${o.marketTrends?.length || 0} trends analyzed`
        : 'Market research completed.';
    }
    case 'competitor_analysis': {
      const o = output as StartupStateSnapshot['competitor_analysis'];
      return o
        ? `${o.competitors?.length || 0} real competitors mapped · ${o.marketGaps?.length || 0} market gaps found`
        : 'Competitor analysis completed.';
    }
    case 'feasibility_analysis': {
      const o = output as StartupStateSnapshot['feasibility_analysis'];
      return o
        ? `Verdict: ${o.overallVerdict} · Est. MVP $${(o.financial?.estimatedMvpCostUsd || 0).toLocaleString()}`
        : 'Feasibility report ready.';
    }
    case 'mvp_architecture': {
      const o = output as StartupStateSnapshot['mvp_architecture'];
      return o
        ? `${o.techStack?.length || 0} stack layers · ${o.databaseSchema?.length || 0} tables · ${o.implementationMilestones?.length || 0} milestones`
        : 'MVP architecture ready.';
    }
    case 'mvp_prototyping': {
      const o = output as StartupStateSnapshot['mvp_prototyping'];
      return o
        ? `${o.coreFeatures?.length || 0} features · ${o.apiEndpoints?.length || 0} endpoints · ${o.estimatedTimeline?.totalWeeks || 0}-week blueprint`
        : 'MVP blueprint generated.';
    }
    case 'pitch_deck': {
      const o = output as StartupStateSnapshot['pitch_deck'];
      return o
        ? `${o.slides?.length || 0} investor slides compiled (${o.fundingStage})`
        : 'Pitch deck generated.';
    }
    case 'investor_feedback': {
      const o = output as StartupStateSnapshot['investor_feedback'];
      return o
        ? `VC Verdict: ${o.investmentVerdict} · ${o.actionableImprovements?.length || 0} refinements`
        : 'Investor evaluation ready.';
    }
  }
}

async function executeAgentKey(
  agentKey: AgentKey,
  state: GraphState,
  signal?: AbortSignal,
): Promise<Partial<StartupStateSnapshot>> {
  const input = {
    projectId: state.projectId,
    startupTitle: state.startupTitle,
    rawIdea: state.rawIdea,
    targetIndustry: state.targetIndustry,
    targetAudience: state.targetAudience,
    geographicMarket: state.geographicMarket,
    businessModel: state.businessModel,
    budgetTier: state.budgetTier,
    preferredTechStack: state.preferredTechStack,
    revisionFeedback: state.revisionFeedback,
    state: state.snapshot,
    signal,
  };

  switch (agentKey) {
    case 'idea_expansion':
      return { idea_expansion: await runIdeaExpansionAgent(input) };
    case 'market_research':
      return { market_research: await runMarketResearchAgent(input) };
    case 'competitor_analysis':
      return { competitor_analysis: await runCompetitorAnalysisAgent(input) };
    case 'feasibility_analysis':
      return { feasibility_analysis: await runFeasibilityAnalysisAgent(input) };
    case 'mvp_architecture':
      return { mvp_architecture: await runMvpArchitectureAgent(input) };
    case 'mvp_prototyping':
      return { mvp_prototyping: await runMvpBlueprintAgent(input) };
    case 'pitch_deck':
      return { pitch_deck: await runPitchDeckAgent(input) };
    case 'investor_feedback':
      return { investor_feedback: await runInvestorFeedbackAgent(input) };
  }
}

/**
 * Dependency-aware execution layers:
 * Layer 1: Idea Expansion
 * Layer 2 (PARALLEL): Market Research + Competitor Analysis
 * Layer 3: Business Feasibility
 * Layer 4: MVP Architecture
 * Layer 5: MVP Blueprint Generator
 * Layer 6: Pitch Deck Generator
 * Layer 7: Investor Feedback
 */
const DEPENDENCY_LAYERS: AgentKey[][] = [
  ['idea_expansion'],
  ['market_research', 'competitor_analysis'],
  ['feasibility_analysis'],
  ['mvp_architecture'],
  ['mvp_prototyping'],
  ['pitch_deck'],
  ['investor_feedback'],
];

export async function runLangGraphWorkflow(params: {
  projectId: string;
  versionNumber: number;
  startupTitle: string;
  rawIdea: string;
  targetIndustry: string;
  targetAudience: string;
  geographicMarket: string;
  businessModel: string;
  budgetTier: string;
  preferredTechStack: string;
  initialSnapshot: StartupStateSnapshot;
  stagesToRun: AgentKey[];
  revisionFeedback?: string;
  signal?: AbortSignal;
  onEvent?: (event: AgentProgressEvent) => void;
}): Promise<{ snapshot: StartupStateSnapshot; failedAgents: AgentKey[] }> {
  const requestedSet = new Set(params.stagesToRun);
  const activeLayers = DEPENDENCY_LAYERS.map((layer) =>
    layer.filter((k) => requestedSet.has(k)),
  ).filter((layer) => layer.length > 0);

  if (activeLayers.length === 0) {
    return { snapshot: params.initialSnapshot, failedAgents: [] };
  }

  const totalSteps = activeLayers.reduce((acc, layer) => acc + layer.length, 0);
  let completedCounter = 0;
  let workingSnapshot: StartupStateSnapshot = { ...params.initialSnapshot };
  const failedTracker = new Set<AgentKey>();

  const builder = new StateGraph(StartupGraphAnnotation);

  for (const layer of activeLayers) {
    for (const agentKey of layer) {
      const meta = AGENT_METADATA[agentKey];
      builder.addNode(agentKey, async (state: GraphState) => {
        if (params.signal?.aborted) {
          throw new Error('Workflow cancelled by user.');
        }

        const startedAt = Date.now();
        const startIso = new Date().toISOString();

        const logEntry = addAgentLog({
          projectId: state.projectId,
          versionNumber: state.versionNumber,
          agentKey,
          status: 'running',
          message: `${meta.name} started${meta.parallelGroup ? ' (parallel research stage)' : ''}.`,
        });

        params.onEvent?.({
          type: 'stage_start',
          agentKey,
          agentName: meta.name,
          parallelGroup: meta.parallelGroup,
          completedSoFar: completedCounter,
          totalSteps,
          log: logEntry,
          timestamp: startIso,
        });

        try {
          const partial = await executeAgentKey(agentKey, state, params.signal);
          const durationMs = Date.now() - startedAt;
          completedCounter += 1;
          workingSnapshot = { ...workingSnapshot, ...partial };
          saveVersionState(state.projectId, state.versionNumber, partial);

          const discoverySummary = summarizeDiscovery(agentKey, partial[agentKey]);
          const completedMsg = `${discoverySummary} (${(durationMs / 1000).toFixed(1)}s)`;
          const completedAt = new Date().toISOString();

          updateAgentLog(logEntry.id, {
            status: 'completed',
            message: completedMsg,
            durationMs,
          });

          const completedLog: AgentExecutionLog = {
            ...logEntry,
            status: 'completed',
            message: completedMsg,
            durationMs,
            createdAt: completedAt,
          };

          params.onEvent?.({
            type: 'stage_complete',
            agentKey,
            agentName: meta.name,
            durationMs,
            discoverySummary,
            output: partial[agentKey],
            completedSoFar: completedCounter,
            totalSteps,
            log: completedLog,
            timestamp: completedAt,
          });

          return {
            snapshot: partial,
            executedAgents: [agentKey],
          };
        } catch (err) {
          const durationMs = Date.now() - startedAt;
          const message = err instanceof Error ? err.message : 'Agent execution failed.';
          const errorAt = new Date().toISOString();
          failedTracker.add(agentKey);

          updateAgentLog(logEntry.id, {
            status: 'error',
            message,
            durationMs,
          });

          const errorLog: AgentExecutionLog = {
            ...logEntry,
            status: 'error',
            message,
            durationMs,
            createdAt: errorAt,
          };

          params.onEvent?.({
            type: 'stage_error',
            agentKey,
            agentName: meta.name,
            error: message,
            log: errorLog,
            timestamp: errorAt,
          });

          // If cancelled by user, halt entire graph immediately
          if (message.includes('Workflow cancelled') || params.signal?.aborted) {
            throw err;
          }

          // For single-agent execution, throw so HTTP route returns clean error status
          if (totalSteps === 1) {
            throw err;
          }

          // For multi-agent pipeline, record failure cleanly and allow downstream agents to proceed gracefully where possible
          return {
            failedAgents: [agentKey],
          };
        }
      });
    }
  }

  // Wire dependency-aware LangGraph DAG edges (fan-out to parallel layers, fan-in to next layer)
  const typedBuilder = builder as unknown as {
    addEdge: (from: string | string[], to: string) => void;
    compile: () => {
      invoke: (input: Partial<GraphState>) => Promise<GraphState>;
    };
  };

  for (const firstNode of activeLayers[0]) {
    typedBuilder.addEdge(START, firstNode);
  }

  for (let i = 0; i < activeLayers.length - 1; i++) {
    const currentLayer = activeLayers[i];
    const nextLayer = activeLayers[i + 1];

    if (currentLayer.length === 1) {
      // Fan-out from single node to all nodes in next layer
      for (const target of nextLayer) {
        typedBuilder.addEdge(currentLayer[0], target);
      }
    } else {
      // Fan-in from parallel nodes to each node in next layer
      for (const target of nextLayer) {
        typedBuilder.addEdge(currentLayer, target);
      }
    }
  }

  for (const lastNode of activeLayers[activeLayers.length - 1]) {
    typedBuilder.addEdge(lastNode, END);
  }

  const compiledGraph = typedBuilder.compile();

  const finalGraphState = await compiledGraph.invoke({
    projectId: params.projectId,
    versionNumber: params.versionNumber,
    startupTitle: params.startupTitle,
    rawIdea: params.rawIdea,
    targetIndustry: params.targetIndustry,
    targetAudience: params.targetAudience,
    geographicMarket: params.geographicMarket,
    businessModel: params.businessModel,
    budgetTier: params.budgetTier,
    preferredTechStack: params.preferredTechStack,
    revisionFeedback: params.revisionFeedback,
    snapshot: workingSnapshot,
    executedAgents: [],
    failedAgents: [],
  });

  const finalSnapshot = finalGraphState.snapshot || workingSnapshot;
  const completedAgents = AGENT_PIPELINE_ORDER.filter((k) => Boolean(finalSnapshot[k]));
  const failedAgents = Array.from(failedTracker);

  params.onEvent?.({
    type: 'pipeline_complete',
    versionNumber: params.versionNumber,
    completedAgents,
    failedAgents,
    timestamp: new Date().toISOString(),
  });

  return { snapshot: finalSnapshot, failedAgents };
}
