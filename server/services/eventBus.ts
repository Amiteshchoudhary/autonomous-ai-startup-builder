import type { Response } from 'express';
import type {
  AgentExecutionLog,
  AgentKey,
  StartupProjectDetail,
} from '../../shared/types.ts';

export interface LiveProjectRunState {
  projectId: string;
  isRunning: boolean;
  isRevising: boolean;
  runningAgents: AgentKey[];
  queuedAgents: AgentKey[];
  completedSoFar: number;
  totalSteps: number;
  bannerText: string;
  errorAgents: Partial<Record<AgentKey, string>>;
  discoveries: Partial<Record<AgentKey, string>>;
  agentStartedAt: Partial<Record<AgentKey, number>>;
  updatedAt: string;
}

export type ProjectSseEventType =
  | 'snapshot'
  | 'run_started'
  | 'version_created'
  | 'stage_start'
  | 'stage_complete'
  | 'stage_error'
  | 'log_updated'
  | 'pipeline_complete'
  | 'run_cancelled'
  | 'project_updated'
  | 'fatal_error';

function createIdleState(projectId: string): LiveProjectRunState {
  return {
    projectId,
    isRunning: false,
    isRevising: false,
    runningAgents: [],
    queuedAgents: [],
    completedSoFar: 0,
    totalSteps: 0,
    bannerText: '',
    errorAgents: {},
    discoveries: {},
    agentStartedAt: {},
    updatedAt: new Date().toISOString(),
  };
}

class ProjectEventBus {
  private subscribers = new Map<string, Set<Response>>();
  private runStates = new Map<string, LiveProjectRunState>();
  private eventSeq = 0;

  getState(projectId: string): LiveProjectRunState {
    return this.runStates.get(projectId) ?? createIdleState(projectId);
  }

  subscriberCount(projectId: string): number {
    return this.subscribers.get(projectId)?.size ?? 0;
  }

  private writeSseFrame(res: Response, eventName: ProjectSseEventType, payload: unknown): void {
    if (res.writableEnded || res.destroyed) return;
    const id = ++this.eventSeq;
    res.write(`id: ${id}\nevent: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  }

  subscribe(
    projectId: string,
    res: Response,
    initialProject: StartupProjectDetail,
  ): () => void {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let room = this.subscribers.get(projectId);
    if (!room) {
      room = new Set<Response>();
      this.subscribers.set(projectId, room);
    }
    room.add(res);

    // Immediate server-authoritative initial sync on connect / reconnect
    this.writeSseFrame(res, 'snapshot', {
      type: 'snapshot',
      runState: this.getState(projectId),
      project: initialProject,
      timestamp: new Date().toISOString(),
    });

    const heartbeat = setInterval(() => {
      if (!res.writableEnded && !res.destroyed) {
        res.write(': keepalive\n\n');
      }
    }, 15_000);

    return () => {
      clearInterval(heartbeat);
      const activeRoom = this.subscribers.get(projectId);
      if (activeRoom) {
        activeRoom.delete(res);
        if (activeRoom.size === 0) {
          this.subscribers.delete(projectId);
        }
      }
    };
  }

  broadcast(projectId: string, eventName: ProjectSseEventType, payload: unknown): void {
    const room = this.subscribers.get(projectId);
    if (!room || room.size === 0) return;

    for (const res of Array.from(room)) {
      if (res.writableEnded || res.destroyed) {
        room.delete(res);
        continue;
      }
      try {
        this.writeSseFrame(res, eventName, payload);
      } catch {
        room.delete(res);
      }
    }
    if (room.size === 0) {
      this.subscribers.delete(projectId);
    }
  }

  beginRun(
    projectId: string,
    stagesToRun: AgentKey[],
    options?: { isRevising?: boolean; bannerText?: string },
  ): LiveProjectRunState {
    const state: LiveProjectRunState = {
      projectId,
      isRunning: true,
      isRevising: Boolean(options?.isRevising),
      runningAgents: [],
      queuedAgents: [...stagesToRun],
      completedSoFar: 0,
      totalSteps: stagesToRun.length,
      bannerText:
        options?.bannerText ||
        `Launching LangGraph workflow (${stagesToRun.length} ${stagesToRun.length === 1 ? 'agent' : 'agents'})...`,
      errorAgents: {},
      discoveries: {},
      agentStartedAt: {},
      updatedAt: new Date().toISOString(),
    };
    this.runStates.set(projectId, state);
    this.broadcast(projectId, 'run_started', {
      type: 'run_started',
      runState: state,
      timestamp: state.updatedAt,
    });
    return state;
  }

  markVersionCreated(projectId: string, versionNumber: number, summaryNote: string): void {
    const current = this.getState(projectId);
    const updated: LiveProjectRunState = {
      ...current,
      bannerText: `Created version v${versionNumber} — running LangGraph refinement...`,
      updatedAt: new Date().toISOString(),
    };
    this.runStates.set(projectId, updated);
    this.broadcast(projectId, 'version_created', {
      type: 'version_created',
      versionNumber,
      summaryNote,
      runState: updated,
      timestamp: updated.updatedAt,
    });
  }

  markStageStart(
    projectId: string,
    params: {
      agentKey: AgentKey;
      agentName: string;
      parallelGroup?: string;
      completedSoFar: number;
      totalSteps: number;
      log?: AgentExecutionLog;
      timestamp: string;
    },
  ): void {
    const current = this.getState(projectId);
    const runningAgents = current.runningAgents.includes(params.agentKey)
      ? current.runningAgents
      : [...current.runningAgents, params.agentKey];
    const queuedAgents = current.queuedAgents.filter((k) => k !== params.agentKey);
    const errorAgents = { ...current.errorAgents };
    delete errorAgents[params.agentKey];

    const bannerText = current.isRevising
      ? `Refining ${params.agentName} (${params.completedSoFar}/${params.totalSteps} completed)...`
      : params.parallelGroup
        ? `Running parallel research (${params.completedSoFar}/${params.totalSteps} completed): ${params.agentName}...`
        : `Executing ${params.agentName} (${params.completedSoFar}/${params.totalSteps} completed)...`;

    const updated: LiveProjectRunState = {
      ...current,
      isRunning: true,
      runningAgents,
      queuedAgents,
      completedSoFar: params.completedSoFar,
      totalSteps: params.totalSteps,
      bannerText,
      errorAgents,
      agentStartedAt: {
        ...current.agentStartedAt,
        [params.agentKey]: Date.now(),
      },
      updatedAt: params.timestamp,
    };
    this.runStates.set(projectId, updated);

    this.broadcast(projectId, 'stage_start', {
      type: 'stage_start',
      ...params,
      runState: updated,
    });
  }

  markStageComplete(
    projectId: string,
    params: {
      agentKey: AgentKey;
      agentName: string;
      durationMs: number;
      discoverySummary: string;
      output: unknown;
      completedSoFar: number;
      totalSteps: number;
      log?: AgentExecutionLog;
      timestamp: string;
    },
  ): void {
    const current = this.getState(projectId);
    const runningAgents = current.runningAgents.filter((k) => k !== params.agentKey);
    const queuedAgents = current.queuedAgents.filter((k) => k !== params.agentKey);
    const agentStartedAt = { ...current.agentStartedAt };
    delete agentStartedAt[params.agentKey];

    const updated: LiveProjectRunState = {
      ...current,
      runningAgents,
      queuedAgents,
      completedSoFar: params.completedSoFar,
      totalSteps: params.totalSteps,
      discoveries: {
        ...current.discoveries,
        [params.agentKey]: params.discoverySummary,
      },
      agentStartedAt,
      updatedAt: params.timestamp,
    };
    this.runStates.set(projectId, updated);

    this.broadcast(projectId, 'stage_complete', {
      type: 'stage_complete',
      ...params,
      runState: updated,
    });
  }

  markStageError(
    projectId: string,
    params: {
      agentKey: AgentKey;
      agentName: string;
      error: string;
      log?: AgentExecutionLog;
      timestamp: string;
    },
  ): void {
    const current = this.getState(projectId);
    const runningAgents = current.runningAgents.filter((k) => k !== params.agentKey);
    const queuedAgents = current.queuedAgents.filter((k) => k !== params.agentKey);
    const agentStartedAt = { ...current.agentStartedAt };
    delete agentStartedAt[params.agentKey];

    const updated: LiveProjectRunState = {
      ...current,
      runningAgents,
      queuedAgents,
      errorAgents: {
        ...current.errorAgents,
        [params.agentKey]: params.error,
      },
      agentStartedAt,
      updatedAt: params.timestamp,
    };
    this.runStates.set(projectId, updated);

    this.broadcast(projectId, 'stage_error', {
      type: 'stage_error',
      ...params,
      runState: updated,
    });
  }

  markPipelineComplete(
    projectId: string,
    params: {
      versionNumber: number;
      completedAgents: AgentKey[];
      failedAgents: AgentKey[];
      timestamp: string;
    },
  ): void {
    const current = this.getState(projectId);
    const updated: LiveProjectRunState = {
      ...current,
      isRunning: false,
      isRevising: false,
      runningAgents: [],
      queuedAgents: [],
      bannerText: '',
      agentStartedAt: {},
      updatedAt: params.timestamp,
    };
    this.runStates.set(projectId, updated);

    this.broadcast(projectId, 'pipeline_complete', {
      type: 'pipeline_complete',
      ...params,
      runState: updated,
    });
  }

  markProjectUpdated(projectId: string, project: StartupProjectDetail): void {
    this.broadcast(projectId, 'project_updated', {
      type: 'project_updated',
      project,
      runState: this.getState(projectId),
      timestamp: new Date().toISOString(),
    });
  }

  markRunFinished(projectId: string): void {
    const current = this.getState(projectId);
    if (!current.isRunning && current.runningAgents.length === 0) return;
    const updated: LiveProjectRunState = {
      ...current,
      isRunning: false,
      isRevising: false,
      runningAgents: [],
      queuedAgents: [],
      bannerText: '',
      agentStartedAt: {},
      updatedAt: new Date().toISOString(),
    };
    this.runStates.set(projectId, updated);
  }

  markRunCancelled(projectId: string): void {
    const current = this.getState(projectId);
    const updated: LiveProjectRunState = {
      ...current,
      isRunning: false,
      isRevising: false,
      runningAgents: [],
      queuedAgents: [],
      bannerText: '',
      agentStartedAt: {},
      updatedAt: new Date().toISOString(),
    };
    this.runStates.set(projectId, updated);
    this.broadcast(projectId, 'run_cancelled', {
      type: 'run_cancelled',
      runState: updated,
      timestamp: updated.updatedAt,
    });
  }

  markFatalError(projectId: string, error: string): void {
    const current = this.getState(projectId);
    const updated: LiveProjectRunState = {
      ...current,
      isRunning: false,
      isRevising: false,
      runningAgents: [],
      queuedAgents: [],
      bannerText: '',
      agentStartedAt: {},
      updatedAt: new Date().toISOString(),
    };
    this.runStates.set(projectId, updated);
    this.broadcast(projectId, 'fatal_error', {
      type: 'fatal_error',
      error,
      runState: updated,
      timestamp: updated.updatedAt,
    });
  }

  clearProject(projectId: string): void {
    this.runStates.delete(projectId);
    const room = this.subscribers.get(projectId);
    if (room) {
      for (const res of Array.from(room)) {
        if (!res.writableEnded) res.end();
      }
      this.subscribers.delete(projectId);
    }
  }
}

export const projectEventBus = new ProjectEventBus();
