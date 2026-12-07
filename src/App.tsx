import {
  AlertCircle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Code2,
  CreditCard,
  FolderKanban,
  Globe2,
  Home,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  LogOut,
  Menu,
  Play,
  Plus,
  Presentation,
  Rocket,
  Scale,
  Shield,
  Square,
  UserCircle2,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AgentExecutionLog,
  AgentKey,
  AuthUser,
  IntegrationStatus,
  NavSection,
  StartupProjectDetail,
  StartupProjectSummary,
} from '../shared/types';
import { AGENT_METADATA, AGENT_PIPELINE_ORDER } from '../shared/types';
import { AuthModal } from './components/AuthModal';
import { BrandLogo } from './components/BrandLogo';
import { CreateStartupView } from './components/CreateStartupView';
import { DashboardView } from './components/DashboardView';
import { IdeaExpansionView } from './components/IdeaExpansionView';
import { LandingPage } from './components/LandingPage';
import { AGENT_VISUAL_THEMES, ShimmerSkeleton } from './components/MotionPrimitives';
import { SavedProjectsView } from './components/SavedProjectsView';
import type { StreamPipelineEvent } from './lib/api';
import {
  ApiError,
  cancelProjectWorkflow,
  createStartupProject,
  deleteStartupProject,
  fetchCurrentUser,
  fetchHealthStatus,
  fetchProjectDetail,
  fetchProjects,
  logoutUser,
  runSingleAgentStage,
  streamFullPipeline,
  streamStartupRevision,
  subscribeToProjectEvents,
} from './lib/api';

// Code-split heavy visualization, diagram, and deck export modules for fast initial load
const MarketResearchView = lazy(() =>
  import('./components/MarketResearchView').then((m) => ({
    default: m.MarketResearchView,
  })),
);
const CompetitorAnalysisView = lazy(() =>
  import('./components/CompetitorAnalysisView').then((m) => ({
    default: m.CompetitorAnalysisView,
  })),
);
const FeasibilityReportView = lazy(() =>
  import('./components/FeasibilityReportView').then((m) => ({
    default: m.FeasibilityReportView,
  })),
);
const MvpArchitectureView = lazy(() =>
  import('./components/MvpArchitectureView').then((m) => ({
    default: m.MvpArchitectureView,
  })),
);
const MvpBlueprintView = lazy(() =>
  import('./components/MvpBlueprintView').then((m) => ({
    default: m.MvpBlueprintView,
  })),
);
const PitchDeckStudioView = lazy(() =>
  import('./components/PitchDeckStudioView').then((m) => ({
    default: m.PitchDeckStudioView,
  })),
);
const InvestorFeedbackView = lazy(() =>
  import('./components/InvestorFeedbackView').then((m) => ({
    default: m.InvestorFeedbackView,
  })),
);
const VibeCodingStudioView = lazy(() =>
  import('./components/VibeCodingStudioView').then((m) => ({
    default: m.VibeCodingStudioView,
  })),
);
const LaunchCenterView = lazy(() =>
  import('./components/LaunchCenterView').then((m) => ({
    default: m.LaunchCenterView,
  })),
);
const BillingPlansView = lazy(() =>
  import('./components/BillingPlansView').then((m) => ({
    default: m.BillingPlansView,
  })),
);
const AdminPanelView = lazy(() =>
  import('./components/AdminPanelView').then((m) => ({
    default: m.AdminPanelView,
  })),
);

interface NavItem {
  id: NavSection;
  label: string;
  group: 'workspace' | 'agents' | 'projects';
  agentKey?: AgentKey;
  adminOnly?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    group: 'workspace',
    icon: LayoutDashboard,
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-700',
  },
  {
    id: 'create',
    label: 'Create Startup',
    group: 'workspace',
    icon: Plus,
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-800',
  },
  {
    id: 'vibe_studio',
    label: 'Vibe Coding Studio',
    group: 'workspace',
    icon: Code2,
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-700',
  },
  {
    id: 'launch_center',
    label: 'Launch Center',
    group: 'workspace',
    icon: Rocket,
    iconBg: 'bg-green-100',
    iconColor: 'text-green-800',
  },
  {
    id: 'idea_expansion',
    label: 'Idea Expansion',
    group: 'agents',
    agentKey: 'idea_expansion',
    icon: Lightbulb,
    iconBg: AGENT_VISUAL_THEMES.idea_expansion.iconBg,
    iconColor: AGENT_VISUAL_THEMES.idea_expansion.iconColor,
  },
  {
    id: 'market_research',
    label: 'Market Research',
    group: 'agents',
    agentKey: 'market_research',
    icon: Globe2,
    iconBg: AGENT_VISUAL_THEMES.market_research.iconBg,
    iconColor: AGENT_VISUAL_THEMES.market_research.iconColor,
  },
  {
    id: 'competitor_analysis',
    label: 'Competitor Analysis',
    group: 'agents',
    agentKey: 'competitor_analysis',
    icon: Scale,
    iconBg: AGENT_VISUAL_THEMES.competitor_analysis.iconBg,
    iconColor: AGENT_VISUAL_THEMES.competitor_analysis.iconColor,
  },
  {
    id: 'feasibility_analysis',
    label: 'Feasibility Analysis',
    group: 'agents',
    agentKey: 'feasibility_analysis',
    icon: BarChart3,
    iconBg: AGENT_VISUAL_THEMES.feasibility_analysis.iconBg,
    iconColor: AGENT_VISUAL_THEMES.feasibility_analysis.iconColor,
  },
  {
    id: 'mvp_architecture',
    label: 'MVP Architecture',
    group: 'agents',
    agentKey: 'mvp_architecture',
    icon: Layers,
    iconBg: AGENT_VISUAL_THEMES.mvp_architecture.iconBg,
    iconColor: AGENT_VISUAL_THEMES.mvp_architecture.iconColor,
  },
  {
    id: 'mvp_prototyping',
    label: 'MVP Blueprint',
    group: 'agents',
    agentKey: 'mvp_prototyping',
    icon: ClipboardList,
    iconBg: AGENT_VISUAL_THEMES.mvp_prototyping.iconBg,
    iconColor: AGENT_VISUAL_THEMES.mvp_prototyping.iconColor,
  },
  {
    id: 'pitch_deck',
    label: 'Pitch Deck Studio',
    group: 'agents',
    agentKey: 'pitch_deck',
    icon: Presentation,
    iconBg: AGENT_VISUAL_THEMES.pitch_deck.iconBg,
    iconColor: AGENT_VISUAL_THEMES.pitch_deck.iconColor,
  },
  {
    id: 'investor_feedback',
    label: 'Investor Feedback',
    group: 'agents',
    agentKey: 'investor_feedback',
    icon: Briefcase,
    iconBg: AGENT_VISUAL_THEMES.investor_feedback.iconBg,
    iconColor: AGENT_VISUAL_THEMES.investor_feedback.iconColor,
  },
  {
    id: 'saved_projects',
    label: 'Saved Projects',
    group: 'projects',
    icon: FolderKanban,
    iconBg: 'bg-green-100',
    iconColor: 'text-green-800',
  },
  {
    id: 'billing',
    label: 'Billing & Plans',
    group: 'projects',
    icon: CreditCard,
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-800',
  },
  {
    id: 'admin',
    label: 'Admin Panel',
    group: 'projects',
    adminOnly: true,
    icon: Shield,
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-800',
  },
];

export default function App() {
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>('landing');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [upgradePromptVisible, setUpgradePromptVisible] = useState(false);

  const [health, setHealth] = useState<IntegrationStatus | null>(null);
  const [projects, setProjects] = useState<StartupProjectSummary[]>([]);
  const [activeProject, setActiveProject] = useState<StartupProjectDetail | null>(null);
  const [selectedVersionNum, setSelectedVersionNum] = useState<number | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [runningAgents, setRunningAgents] = useState<AgentKey[]>([]);
  const [pipelineBannerText, setPipelineBannerText] = useState<string>('');
  const [errorAgents, setErrorAgents] = useState<Partial<Record<AgentKey, string>>>({});
  const [discoveries, setDiscoveries] = useState<Partial<Record<AgentKey, string>>>({});
  const [globalError, setGlobalError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthReason(reason ?? null);
    setAuthModalOpen(true);
  }, []);

  const refreshAccountEntitlements = useCallback(async () => {
    if (!currentUser) return;
    try {
      const fresh = await fetchCurrentUser();
      setCurrentUser(fresh);
    } catch {
      // ignore
    }
  }, [currentUser]);

  const refreshProjectsList = useCallback(async () => {
    const list = await fetchProjects();
    setProjects(list);
    return list;
  }, []);

  const loadProject = useCallback(async (id: string) => {
    const detail = await fetchProjectDetail(id);
    setActiveProject(detail);
    setSelectedVersionNum(detail.currentVersion);
    setErrorAgents({});
    setDiscoveries({});
    return detail;
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [status, list] = await Promise.all([
          fetchHealthStatus().catch(() => null),
          fetchProjects(),
        ]);
        if (!mounted) return;
        setHealth(status);
        setProjects(list);
        if (list.length > 0) {
          const detail = await fetchProjectDetail(list[0].id);
          if (!mounted) return;
          setActiveProject(detail);
          setSelectedVersionNum(detail.currentVersion);
        }
      } catch (err) {
        if (mounted) {
          setGlobalError(err instanceof Error ? err.message : 'Failed to initialize workspace.');
        }
      } finally {
        if (mounted) setIsInitialLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const upsertAgentLog = (
    logs: AgentExecutionLog[],
    incoming?: AgentExecutionLog,
  ): AgentExecutionLog[] => {
    if (!incoming) return logs;
    const idx = logs.findIndex((l) => l.id === incoming.id);
    if (idx !== -1) {
      const next = [...logs];
      next[idx] = incoming;
      return next;
    }
    return [incoming, ...logs].slice(0, 120);
  };

  const syncSummaryFromDetail = useCallback((detail: StartupProjectDetail) => {
    setProjects((prev) => {
      const summary: StartupProjectSummary = {
        id: detail.id,
        title: detail.title,
        rawIdea: detail.rawIdea,
        targetIndustry: detail.targetIndustry,
        targetAudience: detail.targetAudience,
        geographicMarket: detail.geographicMarket,
        businessModel: detail.businessModel,
        budgetTier: detail.budgetTier,
        preferredTechStack: detail.preferredTechStack,
        currentVersion: detail.currentVersion,
        completedAgents: detail.completedAgents,
        status: detail.status,
        createdAt: detail.createdAt,
        updatedAt: detail.updatedAt,
      };
      const exists = prev.some((p) => p.id === detail.id);
      return exists ? prev.map((p) => (p.id === detail.id ? summary : p)) : [summary, ...prev];
    });
  }, []);

  const applyLiveEvent = useCallback(
    (targetProjectId: string, evt: StreamPipelineEvent) => {
      if (evt.type === 'snapshot') {
        if (evt.project && evt.project.id === targetProjectId) {
          setActiveProject(evt.project);
          setSelectedVersionNum((prev) => prev ?? evt.project!.currentVersion);
          syncSummaryFromDetail(evt.project);
        }
        if (evt.runState) {
          setIsPipelineRunning(evt.runState.isRunning);
          setIsRevising(evt.runState.isRevising);
          setRunningAgents(evt.runState.runningAgents);
          setPipelineBannerText(evt.runState.bannerText);
          setErrorAgents(evt.runState.errorAgents);
          setDiscoveries(evt.runState.discoveries);
        }
        return;
      }

      if (evt.type === 'run_started' && evt.runState) {
        setIsPipelineRunning(evt.runState.isRunning);
        setIsRevising(evt.runState.isRevising);
        setRunningAgents(evt.runState.runningAgents);
        setPipelineBannerText(evt.runState.bannerText);
        setErrorAgents({});
        return;
      }

      if (evt.type === 'version_created' && evt.versionNumber) {
        setPipelineBannerText(
          evt.runState?.bannerText ||
            `Created version v${evt.versionNumber} — running LangGraph refinement...`,
        );
        return;
      }

      if (evt.type === 'stage_start' && evt.agentKey) {
        const key = evt.agentKey;
        setIsPipelineRunning(true);
        setRunningAgents((prev) =>
          evt.runState
            ? evt.runState.runningAgents
            : prev.includes(key)
              ? prev
              : [...prev, key],
        );
        setErrorAgents((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        setPipelineBannerText(
          evt.runState?.bannerText ||
            (evt.parallelGroup
              ? `Running parallel research (${evt.completedSoFar ?? 0}/${evt.totalSteps ?? 8} completed): ${evt.agentName}...`
              : `Executing ${evt.agentName} (${evt.completedSoFar ?? 0}/${evt.totalSteps ?? 8} completed)...`),
        );
        if (evt.log) {
          setActiveProject((prev) =>
            prev && prev.id === targetProjectId
              ? { ...prev, logs: upsertAgentLog(prev.logs, evt.log) }
              : prev,
          );
        }
        return;
      }

      if (evt.type === 'stage_complete' && evt.agentKey) {
        const key = evt.agentKey;
        setRunningAgents((prev) =>
          evt.runState ? evt.runState.runningAgents : prev.filter((k) => k !== key),
        );
        if (evt.discoverySummary) {
          setDiscoveries((prev) => ({
            ...prev,
            [key]: evt.discoverySummary!,
          }));
        }
        setActiveProject((prev) => {
          if (!prev || prev.id !== targetProjectId) return prev;
          const updatedVersions = prev.versions.map((v) =>
            v.versionNumber === prev.currentVersion
              ? { ...v, state: { ...v.state, [key]: evt.output } }
              : v,
          );
          const currentVer = updatedVersions.find((v) => v.versionNumber === prev.currentVersion);
          const completedAgents = currentVer
            ? AGENT_PIPELINE_ORDER.filter((k) => {
                const val = currentVer.state[k];
                if (!val) return false;
                if (
                  k === 'mvp_prototyping' &&
                  !(val as { productOverview?: unknown }).productOverview
                ) {
                  return false;
                }
                return true;
              })
            : prev.completedAgents;
          return {
            ...prev,
            versions: updatedVersions,
            completedAgents,
            logs: upsertAgentLog(prev.logs, evt.log),
          };
        });
        return;
      }

      if (evt.type === 'stage_error' && evt.agentKey) {
        const key = evt.agentKey;
        setRunningAgents((prev) =>
          evt.runState ? evt.runState.runningAgents : prev.filter((k) => k !== key),
        );
        setErrorAgents((prev) => ({
          ...prev,
          [key]: evt.error || 'Agent execution failed.',
        }));
        if (evt.log) {
          setActiveProject((prev) =>
            prev && prev.id === targetProjectId
              ? { ...prev, logs: upsertAgentLog(prev.logs, evt.log) }
              : prev,
          );
        }
        return;
      }

      if (evt.type === 'pipeline_complete' || evt.type === 'run_cancelled') {
        setIsPipelineRunning(false);
        setIsRevising(false);
        setRunningAgents([]);
        setPipelineBannerText('');
        return;
      }

      if (evt.type === 'project_updated' && evt.project) {
        if (evt.project.id === targetProjectId) {
          setActiveProject(evt.project);
          setSelectedVersionNum(evt.project.currentVersion);
          syncSummaryFromDetail(evt.project);
        }
        return;
      }

      if (evt.type === 'fatal_error' && evt.error) {
        setIsPipelineRunning(false);
        setIsRevising(false);
        setRunningAgents([]);
        setPipelineBannerText('');
        setGlobalError(evt.error);
      }
    },
    [syncSummaryFromDetail],
  );

  // Persistent Server-Sent Events (EventSource) subscription for the active project
  // Replaces polling and streams real-time progress for all 8 agents across runs & reconnects.
  const activeProjectId = activeProject?.id ?? null;
  useEffect(() => {
    if (!activeProjectId) return;
    const unsubscribe = subscribeToProjectEvents(activeProjectId, (evt) => {
      applyLiveEvent(activeProjectId, evt);
    });
    return () => {
      unsubscribe();
    };
  }, [activeProjectId, applyLiveEvent]);

  const activeVersion = useMemo(() => {
    if (!activeProject) return null;
    if (selectedVersionNum !== null) {
      return (
        activeProject.versions.find((v) => v.versionNumber === selectedVersionNum) ||
        activeProject.versions[0] ||
        null
      );
    }
    return activeProject.versions[0] || null;
  }, [activeProject, selectedVersionNum]);

  const activeSnapshot = activeVersion?.state || {};

  const stopActivePipeline = async () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (activeProject) {
      await cancelProjectWorkflow(activeProject.id);
    }
    setIsPipelineRunning(false);
    setIsRevising(false);
    setRunningAgents([]);
    setPipelineBannerText('');
  };

  const handleRunPipeline = async (
    projectOverride?: StartupProjectDetail,
    stagesOverride?: AgentKey[],
  ) => {
    const targetProject = projectOverride || activeProject;
    if (!targetProject || isPipelineRunning || runningAgents.length > 0) return;

    const latestVer =
      targetProject.versions.find((v) => v.versionNumber === targetProject.currentVersion) ||
      targetProject.versions[0];
    const currentSnap = latestVer?.state || {};

    const remainingStages = AGENT_PIPELINE_ORDER.filter((k) => {
      const val = currentSnap[k];
      if (!val) return true;
      if (k === 'mvp_prototyping' && !(val as { productOverview?: unknown }).productOverview) {
        return true;
      }
      return false;
    });

    const stagesToRun =
      stagesOverride ||
      (remainingStages.length > 0 ? remainingStages : AGENT_PIPELINE_ORDER);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsPipelineRunning(true);
    setGlobalError(null);
    setErrorAgents({});
    setSelectedVersionNum(targetProject.currentVersion);
    setPipelineBannerText(
      `Launching parallel LangGraph pipeline (${stagesToRun.length} agents)...`,
    );

    try {
      await streamFullPipeline(
        targetProject.id,
        { stages: stagesToRun },
        (evt) => applyLiveEvent(targetProject.id, evt),
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setGlobalError(err instanceof Error ? err.message : 'Pipeline execution interrupted.');
        setUpgradePromptVisible(err instanceof ApiError && Boolean(err.upgradeRequired));
      }
    } finally {
      abortControllerRef.current = null;
      setIsPipelineRunning(false);
      setRunningAgents([]);
      setPipelineBannerText('');
      void refreshAccountEntitlements();
    }
  };

  const handleCreateProject = async (input: {
    title?: string;
    rawIdea: string;
    targetIndustry: string;
    targetAudience: string;
    geographicMarket: string;
    businessModel: string;
    budgetTier: string;
    preferredTechStack: string;
    autoRunAll: boolean;
  }) => {
    setIsCreating(true);
    setGlobalError(null);
    setUpgradePromptVisible(false);
    try {
      const created = await createStartupProject({
        title: input.title,
        rawIdea: input.rawIdea,
        targetIndustry: input.targetIndustry,
        targetAudience: input.targetAudience,
        geographicMarket: input.geographicMarket,
        businessModel: input.businessModel,
        budgetTier: input.budgetTier,
        preferredTechStack: input.preferredTechStack,
      });
      setActiveProject(created);
      setSelectedVersionNum(created.currentVersion);
      setDiscoveries({});
      setErrorAgents({});
      syncSummaryFromDetail(created);
      setActiveSection('dashboard');

      if (input.autoRunAll) {
        void handleRunPipeline(created, AGENT_PIPELINE_ORDER);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to create startup project.');
      setUpgradePromptVisible(err instanceof ApiError && Boolean(err.upgradeRequired));
    } finally {
      setIsCreating(false);
    }
  };

  const handleRunSingleAgent = async (agentKey: AgentKey, directive?: string) => {
    if (!activeProject || isPipelineRunning || runningAgents.length > 0) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setRunningAgents([agentKey]);
    setGlobalError(null);
    setErrorAgents((prev) => {
      const copy = { ...prev };
      delete copy[agentKey];
      return copy;
    });
    setSelectedVersionNum(activeProject.currentVersion);

    try {
      const updated = await runSingleAgentStage(
        activeProject.id,
        agentKey,
        directive,
        controller.signal,
      );
      setActiveProject(updated);
      setSelectedVersionNum(updated.currentVersion);
      syncSummaryFromDetail(updated);
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        const msg = err instanceof Error ? err.message : 'Stage execution failed.';
        setErrorAgents((prev) => ({ ...prev, [agentKey]: msg }));
        if (err instanceof ApiError && err.upgradeRequired) {
          setGlobalError(msg);
          setUpgradePromptVisible(true);
        }
      }
    } finally {
      abortControllerRef.current = null;
      setRunningAgents([]);
      void refreshAccountEntitlements();
    }
  };

  const handleSubmitRevision = async (payload: {
    feedback: string;
    summaryNote: string;
    targetStages: AgentKey[];
  }) => {
    if (!activeProject || isPipelineRunning || isRevising) return;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsRevising(true);
    setIsPipelineRunning(true);
    setGlobalError(null);
    setErrorAgents({});
    setPipelineBannerText('Forking new startup version and running refinement agents...');

    try {
      await streamStartupRevision(
        activeProject.id,
        payload,
        (evt) => applyLiveEvent(activeProject.id, evt),
        controller.signal,
      );
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        setGlobalError(err instanceof Error ? err.message : 'Revision workflow failed.');
      }
    } finally {
      abortControllerRef.current = null;
      setIsRevising(false);
      setIsPipelineRunning(false);
      setRunningAgents([]);
      setPipelineBannerText('');
    }
  };

  const handleSelectProject = async (id: string) => {
    try {
      await loadProject(id);
      setActiveSection('dashboard');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to open project.');
    }
  };

  const handleDeleteProject = async (id: string) => {
    await deleteStartupProject(id);
    const updatedList = await refreshProjectsList();
    if (activeProject?.id === id) {
      if (updatedList.length > 0) {
        await loadProject(updatedList[0].id);
      } else {
        setActiveProject(null);
        setSelectedVersionNum(null);
      }
    }
  };

  const handleEnterWorkspace = (section: NavSection = 'dashboard') => {
    setActiveSection(section);
    setViewMode('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const currentNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];
  const activeStartupName =
    activeSnapshot.idea_expansion?.startupName || activeProject?.title || 'No Active Project';
  const runningSet = useMemo(() => new Set(runningAgents), [runningAgents]);

  const completedAgentCount = AGENT_PIPELINE_ORDER.filter((k) => {
    const val = activeSnapshot[k];
    if (!val) return false;
    if (k === 'mvp_prototyping' && !(val as { productOverview?: unknown }).productOverview) {
      return false;
    }
    return true;
  }).length;

  if (viewMode === 'landing') {
    return (
      <LandingPage
        existingProjectsCount={projects.length}
        onStartBuilding={() => handleEnterWorkspace('create')}
        onOpenWorkspace={(section) => handleEnterWorkspace(section || 'dashboard')}
      />
    );
  }

  const renderSectionContent = () => {
    if (isInitialLoading) {
      return <ShimmerSkeleton cards={4} />;
    }

    if (activeSection === 'create') {
      return (
        <CreateStartupView
          onCreateProject={handleCreateProject}
          isSubmitting={isCreating}
        />
      );
    }

    if (activeSection === 'saved_projects') {
      return (
        <SavedProjectsView
          projects={projects}
          activeProjectId={activeProject?.id || null}
          onSelectProject={handleSelectProject}
          onDeleteProject={handleDeleteProject}
          onCreateNew={() => setActiveSection('create')}
        />
      );
    }

    if (activeSection === 'vibe_studio') {
      return (
        <Suspense fallback={<ShimmerSkeleton cards={3} />}>
          <VibeCodingStudioView
            currentUser={currentUser}
            activeProject={activeProject}
            onRequireAuth={openAuthModal}
            onNavigate={setActiveSection}
            onUserUpdated={setCurrentUser}
          />
        </Suspense>
      );
    }

    if (activeSection === 'launch_center') {
      return (
        <Suspense fallback={<ShimmerSkeleton cards={3} />}>
          <LaunchCenterView
            currentUser={currentUser}
            activeProject={activeProject}
            onRequireAuth={openAuthModal}
            onNavigate={setActiveSection}
            onUserUpdated={setCurrentUser}
          />
        </Suspense>
      );
    }

    if (activeSection === 'billing') {
      return (
        <Suspense fallback={<ShimmerSkeleton cards={4} />}>
          <BillingPlansView
            currentUser={currentUser}
            onRequireAuth={openAuthModal}
            onUserUpdated={setCurrentUser}
          />
        </Suspense>
      );
    }

    if (activeSection === 'admin') {
      if (!currentUser || currentUser.role !== 'admin') {
        return (
          <div className="bg-white border border-rose-200 rounded-2xl p-8 text-center">
            <h2 className="text-lg font-bold text-stone-900">Administrator Access Required</h2>
            <p className="mt-1 text-xs text-stone-600">
              Sign in with an administrator account to access platform pricing and user controls.
            </p>
          </div>
        );
      }
      return (
        <Suspense fallback={<ShimmerSkeleton cards={4} />}>
          <AdminPanelView />
        </Suspense>
      );
    }

    if (activeSection === 'dashboard') {
      return (
        <DashboardView
          project={activeProject}
          activeVersion={activeVersion}
          health={health}
          currentUser={currentUser}
          runningAgents={runningAgents}
          isPipelineRunning={isPipelineRunning}
          errorAgents={errorAgents}
          discoveries={discoveries}
          onNavigate={setActiveSection}
          onRunAllAgents={() => handleRunPipeline()}
          onStopWorkflow={stopActivePipeline}
          onRunSingleAgent={(key) => handleRunSingleAgent(key)}
          onRequireAuth={openAuthModal}
        />
      );
    }

    if (!activeProject || !activeVersion) {
      return (
        <div className="bg-white border border-stone-200 rounded-xl p-8 text-center">
          <h2 className="text-lg font-bold text-stone-900">
            Select or create a startup project first
          </h2>
          <p className="mt-1.5 text-sm text-stone-600 max-w-md mx-auto">
            Create a startup concept so the {currentNavMeta.label} agent has context to analyze.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('create')}
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white btn-primary-gradient rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Create Startup
          </button>
        </div>
      );
    }

    switch (activeSection) {
      case 'idea_expansion':
        return (
          <IdeaExpansionView
            data={activeSnapshot.idea_expansion}
            isRunning={runningSet.has('idea_expansion')}
            error={errorAgents.idea_expansion}
            onRun={(d) => handleRunSingleAgent('idea_expansion', d)}
          />
        );
      case 'market_research':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={3} />}>
            <MarketResearchView
              data={activeSnapshot.market_research}
              isRunning={runningSet.has('market_research')}
              error={errorAgents.market_research}
              onRun={(d) => handleRunSingleAgent('market_research', d)}
            />
          </Suspense>
        );
      case 'competitor_analysis':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={3} />}>
            <CompetitorAnalysisView
              data={activeSnapshot.competitor_analysis}
              startupName={activeStartupName}
              isRunning={runningSet.has('competitor_analysis')}
              error={errorAgents.competitor_analysis}
              onRun={(d) => handleRunSingleAgent('competitor_analysis', d)}
            />
          </Suspense>
        );
      case 'feasibility_analysis':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={4} />}>
            <FeasibilityReportView
              data={activeSnapshot.feasibility_analysis}
              isRunning={runningSet.has('feasibility_analysis')}
              error={errorAgents.feasibility_analysis}
              onRun={(d) => handleRunSingleAgent('feasibility_analysis', d)}
            />
          </Suspense>
        );
      case 'mvp_architecture':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={4} />}>
            <MvpArchitectureView
              data={activeSnapshot.mvp_architecture}
              isRunning={runningSet.has('mvp_architecture')}
              error={errorAgents.mvp_architecture}
              onRun={(d) => handleRunSingleAgent('mvp_architecture', d)}
            />
          </Suspense>
        );
      case 'mvp_prototyping':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={4} />}>
            <MvpBlueprintView
              data={activeSnapshot.mvp_prototyping}
              isRunning={runningSet.has('mvp_prototyping')}
              error={errorAgents.mvp_prototyping}
              onRun={(d) => handleRunSingleAgent('mvp_prototyping', d)}
            />
          </Suspense>
        );
      case 'pitch_deck':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={3} />}>
            <PitchDeckStudioView
              data={activeSnapshot.pitch_deck}
              startupName={activeStartupName}
              isRunning={runningSet.has('pitch_deck')}
              error={errorAgents.pitch_deck}
              onRun={(d) => handleRunSingleAgent('pitch_deck', d)}
            />
          </Suspense>
        );
      case 'investor_feedback':
        return (
          <Suspense fallback={<ShimmerSkeleton cards={3} />}>
            <InvestorFeedbackView
              data={activeSnapshot.investor_feedback}
              versions={activeProject.versions}
              activeVersionNumber={activeVersion.versionNumber}
              isRunning={runningSet.has('investor_feedback')}
              isRevising={isRevising}
              error={errorAgents.investor_feedback}
              onRun={(d) => handleRunSingleAgent('investor_feedback', d)}
              onSubmitRevision={handleSubmitRevision}
              onSelectVersion={(vNum) => setSelectedVersionNum(vNum)}
            />
          </Suspense>
        );
      default:
        return null;
    }
  };

  const renderSidebarLinks = (closeOnSelect = false) => (
    <div className="flex flex-col h-full luxury-sidebar text-stone-800">
      <div className="h-[3px] w-full indian-accent-strip shrink-0" />

      {/* Brand Header */}
      <div className="px-4 h-13 flex items-center justify-between border-b border-amber-200/60 shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveSection('dashboard');
            if (closeOnSelect) setMobileNavOpen(false);
          }}
          className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 rounded-lg"
        >
          <BrandLogo size="sm" />
        </button>

        {closeOnSelect ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="p-1.5 text-stone-500 hover:text-stone-900 rounded-lg"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setViewMode('landing')}
            title="Return to Landing Page"
            className="p-1.5 text-stone-500 hover:text-pink-700 hover:bg-pink-50 rounded-lg transition-colors"
            aria-label="Return to Landing Page"
          >
            <Home className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Quick Venture Switcher Strip */}
      {projects.length > 0 && (
        <div className="px-3 py-2 border-b border-amber-200/50 bg-gradient-to-r from-amber-50/60 via-white to-pink-50/40 shrink-0">
          <label className="block text-[9.5px] font-mono font-semibold uppercase tracking-wider text-amber-800/80 mb-1">
            Active Venture
          </label>
          <select
            aria-label="Switch startup project"
            value={activeProject?.id || ''}
            onChange={(e) => {
              if (e.target.value) void handleSelectProject(e.target.value);
              if (closeOnSelect) setMobileNavOpen(false);
            }}
            className="w-full px-2.5 py-1.5 text-xs font-semibold text-stone-900 bg-white border border-amber-200/90 rounded-lg shadow-2xs focus:outline-none focus:border-pink-600 truncate cursor-pointer"
          >
            {projects.map((proj) => (
              <option key={proj.id} value={proj.id}>
                {proj.title} (v{proj.currentVersion})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Navigation Groups — Zero Visible Scrollbar, Ultra-Clean Fit */}
      <nav className="flex-1 overflow-y-auto no-scrollbar px-2.5 py-2.5 space-y-2.5">
        {(['workspace', 'agents', 'projects'] as const).map((group) => {
          const groupLabel =
            group === 'workspace'
              ? 'Workspace & Studio'
              : group === 'agents'
                ? '8-Agent Intelligence'
                : 'Account & Billing';
          const items = NAV_ITEMS.filter(
            (i) => i.group === group && (!i.adminOnly || currentUser?.role === 'admin'),
          );

          return (
            <div key={group}>
              <div className="px-2.5 mb-1 text-[9.5px] font-mono font-bold uppercase tracking-widest text-stone-400">
                {groupLabel}
              </div>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  const agentKey = item.agentKey;
                  const rawVal = agentKey ? activeSnapshot[agentKey] : undefined;
                  const isAgentDone = Boolean(
                    rawVal &&
                      (agentKey !== 'mvp_prototyping' ||
                        (rawVal as { productOverview?: unknown }).productOverview),
                  );
                  const isAgentRunning = Boolean(agentKey && runningSet.has(agentKey));
                  const hasAgentErr = Boolean(agentKey && errorAgents[agentKey]);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveSection(item.id);
                        if (closeOnSelect) setMobileNavOpen(false);
                      }}
                      className={`group relative w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-all ${
                        isActive
                          ? 'text-pink-950 font-bold'
                          : 'text-stone-700 hover:bg-amber-50/75 hover:text-stone-950 font-medium'
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={closeOnSelect ? 'activeNavMobile' : 'activeNavDesktop'}
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-gradient-to-r from-pink-50 via-amber-50/50 to-white border border-pink-200/90 shadow-[0_2px_8px_-3px_rgba(190,24,93,0.16)]"
                        >
                          <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-gradient-to-b from-pink-600 to-amber-500" />
                        </motion.span>
                      )}

                      <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${item.iconBg} ${item.iconColor} ${
                            isActive ? 'ring-1 ring-pink-300/60 shadow-2xs' : 'opacity-90 group-hover:opacity-100'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
                        <span className="truncate">{item.label}</span>
                      </span>

                      {agentKey && (
                        <span className="relative z-10 shrink-0">
                          {isAgentRunning ? (
                            <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                          ) : hasAgentErr ? (
                            <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                          ) : isAgentDone ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                          ) : (
                            <span className="text-[10px] font-mono tabular-nums text-stone-400 group-hover:text-pink-700 transition-colors">
                              0{AGENT_METADATA[agentKey].index}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}

        {closeOnSelect && (
          <div className="pt-2 border-t border-stone-200">
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                setViewMode('landing');
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-stone-100 transition-colors"
            >
              <Home className="w-4 h-4 text-pink-700" />
              Home Overview
            </button>
          </div>
        )}
      </nav>

      {/* Compact Luxury Venture Progress Footer */}
      {activeProject && (
        <div className="px-3.5 py-2.5 border-t border-amber-200/60 bg-gradient-to-r from-[#FAF6EA] via-white to-[#FDF2F8]/60 shrink-0">
          <div className="flex items-center justify-between text-[10.5px] font-mono">
            <span className="font-semibold text-stone-600 truncate pr-2">{activeStartupName}</span>
            <span className="tabular-nums text-green-700 font-bold shrink-0">
              {completedAgentCount}/8 Ready
            </span>
          </div>
          <div className="mt-1.5 w-full h-1.5 bg-stone-200/80 rounded-full overflow-hidden">
            <div
              className="h-full indian-accent-strip transition-all duration-500"
              style={{
                width: `${Math.round((completedAgentCount / 8) * 100)}%`,
              }}
            />
          </div>
          {health && (
            <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-stone-500">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-600" />
                {health.geminiModel}
              </span>
              <span className="text-pink-700 font-semibold">v{activeVersion?.versionNumber || 1}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen saas-canvas text-stone-900 overflow-x-clip">
      {/* Desktop Permanently Anchored Luxury Sidebar (Zero Scrollbar, Never Scrolls Away) */}
      <aside className="hidden lg:flex lg:flex-col fixed inset-y-0 left-0 w-64 z-30 border-r border-amber-200/70 bg-white shadow-[4px_0_28px_-14px_rgba(180,83,9,0.14)]">
        {renderSidebarLinks(false)}
      </aside>

      {/* Animated Mobile Slide-Over Sidebar */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              className="fixed inset-0 bg-stone-900/45 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-68 max-w-[85vw] h-full shadow-xl z-10"
            >
              {renderSidebarLinks(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell Offset Cleanly by Fixed Sidebar Width */}
      <div className="lg:pl-64 min-h-screen flex flex-col min-w-0">
        {/* Clean Top Bar */}
        <header className="sticky top-0 z-20 h-14 glass-header border-b border-stone-200/90 px-4 sm:px-7 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-stone-600 hover:text-pink-700 rounded-lg"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-sm min-w-0">
              <button
                type="button"
                onClick={() => setViewMode('landing')}
                className="text-stone-500 hover:text-pink-700 hidden sm:inline whitespace-nowrap transition-colors"
              >
                Home
              </button>
              <span className="text-stone-300 hidden sm:inline">/</span>
              <span className="font-medium text-stone-600 truncate max-w-[140px] sm:max-w-[260px]">
                {activeStartupName}
              </span>
              <span className="text-stone-300">/</span>
              <span className="font-semibold text-stone-900 whitespace-nowrap">
                {currentNavMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeProject && activeProject.versions.length > 1 && (
              <select
                aria-label="Select startup version"
                value={activeVersion?.versionNumber || activeProject.currentVersion}
                onChange={(e) => setSelectedVersionNum(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs font-mono bg-amber-50 border border-amber-300 rounded-lg text-amber-900 font-semibold focus:outline-none focus:border-pink-600"
              >
                {activeProject.versions.map((v) => (
                  <option key={v.versionNumber} value={v.versionNumber}>
                    v{v.versionNumber}
                  </option>
                ))}
              </select>
            )}

            {currentUser ? (
              <div className="hidden md:flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-amber-50/90 border border-amber-200/90 text-xs">
                <button
                  type="button"
                  onClick={() => setActiveSection('billing')}
                  className="inline-flex items-center gap-1.5 font-semibold text-stone-900 hover:text-pink-800"
                  title="View Subscription & AI Credits"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-600" />
                  <span className="font-mono">{currentUser.subscription.creditsRemaining} cr</span>
                  <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white border border-amber-200 text-pink-800">
                    {currentUser.subscription.planSlug}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await logoutUser();
                    setCurrentUser(null);
                    const list = await refreshProjectsList();
                    if (list.length > 0) {
                      await loadProject(list[0].id);
                    } else {
                      setActiveProject(null);
                      setSelectedVersionNum(null);
                    }
                    setActiveSection('dashboard');
                  }}
                  title={`Sign out (${currentUser.email})`}
                  className="p-1 text-stone-500 hover:text-rose-700 rounded"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-800 bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 whitespace-nowrap shrink-0 transition-colors"
              >
                <UserCircle2 className="w-3.5 h-3.5 text-pink-700" />
                Sign In
              </button>
            )}

            {isPipelineRunning || runningAgents.length > 0 ? (
              <button
                type="button"
                onClick={stopActivePipeline}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-300 rounded-lg hover:bg-rose-100 whitespace-nowrap shrink-0 transition-colors"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop Workflow
              </button>
            ) : activeProject ? (
              <button
                type="button"
                onClick={() => handleRunPipeline()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white btn-primary-gradient rounded-lg whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Run All Agents
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveSection('create')}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white btn-primary-gradient rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Startup
              </button>
            )}
          </div>
        </header>

        {/* Active Live Pipeline Progress Strip */}
        <AnimatePresence>
          {(isPipelineRunning || runningAgents.length > 0) && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="bg-amber-50 text-stone-900 px-4 sm:px-7 py-2 flex items-center justify-between gap-3 text-xs border-b border-amber-200">
                <div className="flex items-center gap-2 min-w-0">
                  <Loader2 className="w-3.5 h-3.5 text-pink-700 animate-spin shrink-0" />
                  <span className="font-medium truncate">
                    {pipelineBannerText ||
                      `Running ${runningAgents.map((k) => AGENT_METADATA[k].shortName).join(' & ')}...`}
                  </span>
                </div>
                <span className="font-mono text-amber-900 font-semibold whitespace-nowrap shrink-0">
                  {runningAgents.length > 1 ? 'Parallel Execution' : 'Live SSE Stream'}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Global Error / Upgrade Banner */}
        {globalError && (
          <div className="mx-4 sm:mx-7 mt-3 p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <span>{globalError}</span>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {upgradePromptVisible && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalError(null);
                    setUpgradePromptVisible(false);
                    setActiveSection('billing');
                  }}
                  className="px-3 py-1 rounded-lg bg-pink-700 text-white text-xs font-semibold hover:bg-pink-800"
                >
                  Upgrade Plan
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setGlobalError(null);
                  setUpgradePromptVisible(false);
                }}
                className="text-xs font-semibold text-rose-800 hover:underline whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Full-Width High-Density Viewport */}
        <main className="flex-1 w-full max-w-[1560px] mx-auto px-4 sm:px-7 py-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${activeSection}-${activeProject?.id || 'none'}-${activeVersion?.versionNumber || 0}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {renderSectionContent()}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Founder Authentication Modal */}
      <AuthModal
        open={authModalOpen}
        reasonMessage={authReason}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={async (user) => {
          setCurrentUser(user);
          const list = await refreshProjectsList();
          if (list.length > 0) {
            await loadProject(list[0].id);
          } else {
            setActiveProject(null);
            setSelectedVersionNum(null);
          }
        }}
      />
    </div>
  );
}
