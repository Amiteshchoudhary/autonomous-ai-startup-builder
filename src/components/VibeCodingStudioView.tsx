import {
  AlertCircle,
  CheckCircle2,
  Code2,
  Download,
  FileCode2,
  History,
  Layers,
  Loader2,
  Lock,
  Monitor,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Smartphone,
  Tablet,
  Trash2,
  Wand2,
  Wrench,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  AuthUser,
  GeneratedApp,
  NavSection,
  StartupProjectDetail,
} from '../../shared/types';
import {
  ApiError,
  deleteVibeApp,
  downloadVibeAppZip,
  fetchVibeApps,
  generateVibeApp,
  restoreVibeAppVersion,
  runVibeAppTests,
  saveVibeAppFiles,
  sendVibeChatEdit,
} from '../lib/api';

interface VibeCodingStudioViewProps {
  currentUser: AuthUser | null;
  activeProject: StartupProjectDetail | null;
  onRequireAuth: (reason?: string) => void;
  onNavigate: (section: NavSection) => void;
  onUserUpdated: (user: AuthUser) => void;
}

/**
 * Safely assembles index.html + styles.css + app.js into a standalone srcDoc
 * rendered inside <iframe sandbox="allow-scripts"> (strictly NO allow-same-origin).
 */
function buildSandboxedPreviewDoc(app: GeneratedApp | null): string {
  if (!app) return '';
  const htmlFile = app.files.find((f) => f.path === 'index.html');
  if (!htmlFile) {
    return '<!DOCTYPE html><html><body style="font-family:sans-serif;padding:24px;color:#57534e;">No index.html entrypoint found in this project.</body></html>';
  }

  let doc = htmlFile.content;
  const cssFiles = app.files.filter((f) => f.path.endsWith('.css'));
  const jsFiles = app.files.filter((f) => f.path.endsWith('.js'));

  const combinedCss = cssFiles.map((f) => `/* ${f.path} */\n${f.content}`).join('\n\n');
  const combinedJs = jsFiles.map((f) => `// ${f.path}\n${f.content}`).join('\n\n');

  // Remove local stylesheet/script tags that cannot resolve in srcDoc and inject inline equivalents
  doc = doc.replace(/<link[^>]+href=["'](?!https?:\/\/)[^"']+\.css["'][^>]*>/gi, '');
  doc = doc.replace(/<script[^>]+src=["'](?!https?:\/\/)[^"']+\.js["'][^>]*><\/script>/gi, '');

  const styleBlock = `<style>\n${combinedCss}\n</style>`;
  const scriptBlock = `<script>\ntry {\n${combinedJs}\n} catch (err) {\n  const pre = document.createElement('pre');\n  pre.style.cssText = 'background:#fff1f2;color:#9f1239;padding:12px;margin:12px;border:1px solid #fecdd3;border-radius:8px;font-size:12px;white-space:pre-wrap;';\n  pre.textContent = 'Runtime Preview Error: ' + (err && err.message ? err.message : String(err));\n  document.body.prepend(pre);\n}\n</script>`;

  if (/<\/head>/i.test(doc)) {
    doc = doc.replace(/<\/head>/i, `${styleBlock}\n</head>`);
  } else {
    doc = `${styleBlock}\n${doc}`;
  }

  if (/<\/body>/i.test(doc)) {
    doc = doc.replace(/<\/body>/i, `${scriptBlock}\n</body>`);
  } else {
    doc = `${doc}\n${scriptBlock}`;
  }

  return doc;
}

export function VibeCodingStudioView({
  currentUser,
  activeProject,
  onRequireAuth,
  onNavigate,
  onUserUpdated,
}: VibeCodingStudioViewProps) {
  const [apps, setApps] = useState<GeneratedApp[]>([]);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('index.html');
  const [editorContent, setEditorContent] = useState<string>('');
  const [editorDirty, setEditorDirty] = useState(false);

  const [centerTab, setCenterTab] = useState<'code' | 'tests' | 'versions'>('code');
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>('desktop');
  const [previewNonce, setPreviewNonce] = useState(0);

  const [newPrompt, setNewPrompt] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [loadingApps, setLoadingApps] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sendingChat, setSendingChat] = useState(false);
  const [runningTests, setRunningTests] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    upgradeRequired?: boolean;
  } | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const selectedApp = useMemo(
    () => apps.find((a) => a.id === selectedAppId) || apps[0] || null,
    [apps, selectedAppId],
  );

  const loadApps = useCallback(async () => {
    if (!currentUser) return;
    setLoadingApps(true);
    try {
      const list = await fetchVibeApps();
      setApps(list);
      if (list.length > 0 && !selectedAppId) {
        setSelectedAppId(list[0].id);
      }
    } catch (err) {
      setErrorBanner({
        message: err instanceof Error ? err.message : 'Failed to load Vibe Studio apps.',
      });
    } finally {
      setLoadingApps(false);
    }
  }, [currentUser?.id, selectedAppId]);

  useEffect(() => {
    void loadApps();
  }, [loadApps]);

  // Keep editor synced when selected app or file changes
  useEffect(() => {
    if (!selectedApp) {
      setEditorContent('');
      setEditorDirty(false);
      return;
    }
    const found =
      selectedApp.files.find((f) => f.path === selectedFilePath) || selectedApp.files[0];
    if (found) {
      if (found.path !== selectedFilePath) {
        setSelectedFilePath(found.path);
      }
      setEditorContent(found.content);
      setEditorDirty(false);
    }
  }, [selectedApp, selectedFilePath]);

  const previewDoc = useMemo(() => buildSandboxedPreviewDoc(selectedApp), [selectedApp]);

  const handleError = (err: unknown) => {
    if (err instanceof ApiError) {
      setErrorBanner({ message: err.message, upgradeRequired: err.upgradeRequired });
    } else {
      setErrorBanner({ message: err instanceof Error ? err.message : 'Operation failed.' });
    }
  };

  const handleGenerateApp = async (useStartupContext: boolean) => {
    if (!currentUser) {
      onRequireAuth('Sign in to generate and preview applications in AI Vibe Coding Studio.');
      return;
    }
    const promptText =
      newPrompt.trim() ||
      (useStartupContext && activeProject
        ? `Build a complete, responsive, interactive MVP application for ${activeProject.title}: ${activeProject.rawIdea}`
        : '');

    if (promptText.length < 8) {
      setErrorBanner({
        message: 'Describe the application you want to build (at least 8 characters).',
      });
      return;
    }

    setGenerating(true);
    setErrorBanner(null);
    setSuccessNote(null);
    try {
      const res = await generateVibeApp({
        prompt: promptText,
        projectId: useStartupContext && activeProject ? activeProject.id : null,
      });
      setApps((prev) => [res.app, ...prev]);
      setSelectedAppId(res.app.id);
      setSelectedFilePath('index.html');
      setNewPrompt('');
      onUserUpdated({ ...currentUser, subscription: res.subscription });
      setSuccessNote(
        `Built "${res.app.name}" (${res.app.files.length} files) and passed initial isolated QA checks.`,
      );
    } catch (err) {
      handleError(err);
    } finally {
      setGenerating(false);
    }
  };

  const handleChatEdit = async (customInstruction?: string) => {
    if (!currentUser || !selectedApp) return;
    const instruction = (customInstruction ?? chatInput).trim();
    if (instruction.length < 4) return;

    setSendingChat(true);
    setErrorBanner(null);
    setSuccessNote(null);
    try {
      const res = await sendVibeChatEdit(selectedApp.id, instruction, selectedFilePath);
      setApps((prev) => prev.map((a) => (a.id === res.app.id ? res.app : a)));
      if (!customInstruction) setChatInput('');
      setPreviewNonce((n) => n + 1);
      onUserUpdated({ ...currentUser, subscription: res.subscription });
      setSuccessNote(
        `Updated ${res.modifiedFiles.join(', ')} (saved snapshot v${res.app.activeVersion}).`,
      );
    } catch (err) {
      handleError(err);
    } finally {
      setSendingChat(false);
    }
  };

  const handleSaveManualFile = async () => {
    if (!selectedApp || !editorDirty) return;
    setSavingFile(true);
    setErrorBanner(null);
    try {
      const updated = await saveVibeAppFiles(
        selectedApp.id,
        [{ path: selectedFilePath, content: editorContent }],
        `Edited ${selectedFilePath}`,
      );
      setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setEditorDirty(false);
      setPreviewNonce((n) => n + 1);
      setSuccessNote(`Saved ${selectedFilePath} as v${updated.activeVersion}.`);
    } catch (err) {
      handleError(err);
    } finally {
      setSavingFile(false);
    }
  };

  const handleRunTests = async () => {
    if (!currentUser || !selectedApp) return;
    setRunningTests(true);
    setCenterTab('tests');
    setErrorBanner(null);
    try {
      const res = await runVibeAppTests(selectedApp.id);
      setApps((prev) => prev.map((a) => (a.id === res.app.id ? res.app : a)));
      onUserUpdated({ ...currentUser, subscription: res.subscription });
    } catch (err) {
      handleError(err);
    } finally {
      setRunningTests(false);
    }
  };

  const handleAutoFixFailures = async () => {
    if (!selectedApp?.latestTestReport) return;
    const failed = selectedApp.latestTestReport.cases.filter((c) => c.status === 'failed');
    if (failed.length === 0) return;
    const fixInstruction = `Fix ALL failed automated QA tests cleanly:\n${failed
      .map((f) => `- [${f.category}] ${f.name} (${f.file || 'project'}): ${f.details}. Suggested fix: ${f.suggestedFix || 'Repair cleanly'}`)
      .join('\n')}`;
    await handleChatEdit(fixInstruction);
  };

  const handleRestoreVersion = async (versionNumber: number) => {
    if (!selectedApp) return;
    try {
      const restored = await restoreVibeAppVersion(selectedApp.id, versionNumber);
      setApps((prev) => prev.map((a) => (a.id === restored.id ? restored : a)));
      setPreviewNonce((n) => n + 1);
      setSuccessNote(`Restored snapshot v${versionNumber} as new v${restored.activeVersion}.`);
    } catch (err) {
      handleError(err);
    }
  };

  const handleDeleteApp = async (appId: string) => {
    try {
      await deleteVibeApp(appId);
      setApps((prev) => {
        const next = prev.filter((a) => a.id !== appId);
        if (selectedAppId === appId) {
          setSelectedAppId(next[0]?.id ?? null);
        }
        return next;
      });
    } catch (err) {
      handleError(err);
    }
  };

  // Gate view cleanly for unauthenticated or Free-plan users
  if (!currentUser) {
    return (
      <div className="premium-card rounded-2xl overflow-hidden">
        <div className="h-[3.5px] w-full indian-accent-strip" />
        <div className="p-8 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-pink-100 text-pink-700 flex items-center justify-center mx-auto">
            <Code2 className="w-6 h-6" />
          </div>
          <h1 className="mt-4 font-editorial text-2xl font-bold text-stone-900">
            AI Vibe Coding Studio
          </h1>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            Turn your startup research or any plain-English prompt into a working, multi-file web
            application with live sandbox preview, conversational code editing, version rollback,
            and automated QA validation.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in to access AI Vibe Coding Studio.')}
            className="mt-5 px-5 py-2.5 rounded-xl text-sm font-semibold text-white btn-primary-gradient"
          >
            Sign In / Create Account to Enter Studio
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser.subscription.features.canAccessVibeStudio) {
    return (
      <div className="premium-card rounded-2xl overflow-hidden">
        <div className="h-[3.5px] w-full indian-accent-strip" />
        <div className="p-8 text-center max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="mt-4 font-editorial text-2xl font-bold text-stone-900">
            Unlock AI Vibe Coding Studio
          </h1>
          <p className="mt-2 text-sm text-stone-600 leading-relaxed">
            Your current <strong>{currentUser.subscription.planName}</strong> plan includes startup
            idea validation and basic research. Upgrade to <strong>Starter</strong> or{' '}
            <strong>Pro Builder</strong> to generate full applications, edit code conversationally,
            run automated QA tests, and preview live in an isolated sandbox.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('billing')}
            className="mt-5 px-5 py-2.5 rounded-xl text-sm font-semibold text-white btn-primary-gradient inline-flex items-center gap-2"
          >
            View Subscription Plans & Upgrade
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Studio Header Bar */}
      <section className="premium-card rounded-2xl overflow-hidden">
        <div className="h-[3px] w-full indian-accent-strip" />
        <div className="px-5 py-3.5 bg-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-pink-100 text-pink-700 flex items-center justify-center shrink-0">
              <Code2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-stone-900 truncate">
                AI Vibe Coding Studio
              </h1>
              <p className="text-xs text-stone-500 truncate">
                Conversational AI IDE · Multi-file Code Editor · Isolated Live Sandbox · Automated QA
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {apps.length > 0 && (
              <select
                aria-label="Select Vibe Studio application"
                value={selectedApp?.id || ''}
                onChange={(e) => setSelectedAppId(e.target.value)}
                className="px-3 py-1.5 text-xs font-semibold bg-amber-50/80 border border-amber-300 rounded-lg text-stone-900 max-w-[220px]"
              >
                {apps.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} (v{a.activeVersion})
                  </option>
                ))}
              </select>
            )}

            {selectedApp && (
              <>
                <button
                  type="button"
                  disabled={runningTests}
                  onClick={handleRunTests}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-50 border border-green-300 text-green-900 hover:bg-green-100 transition-colors"
                >
                  {runningTests ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-green-700" />
                  )}
                  Test My Application
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void downloadVibeAppZip(
                      selectedApp.id,
                      `${selectedApp.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.zip`,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-stone-300 text-stone-800 hover:bg-amber-50"
                >
                  <Download className="w-3.5 h-3.5 text-amber-700" />
                  ZIP
                </button>

                <button
                  type="button"
                  onClick={() => onNavigate('launch_center')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white btn-primary-gradient"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  Deploy
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {errorBanner && (
        <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorBanner.message}</span>
          </div>
          {errorBanner.upgradeRequired && (
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="px-3 py-1 rounded-lg bg-pink-700 text-white font-semibold hover:bg-pink-800"
            >
              Upgrade Plan
            </button>
          )}
        </div>
      )}

      {successNote && (
        <div className="px-4 py-2.5 rounded-xl bg-green-50 border border-green-200 text-xs text-green-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0" />
          <span>{successNote}</span>
        </div>
      )}

      {/* New Application Generator Bar (Bridges directly from 8-Agent Startup Research!) */}
      <section className="bg-white border border-amber-200/80 rounded-2xl p-4 shadow-2xs">
        <div className="flex flex-col lg:flex-row gap-2.5">
          <input
            type="text"
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            placeholder="Describe a new web app to generate (e.g., 'Build a SaaS customer CRM with pipeline board, revenue analytics, and invoice modal')..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-stone-50/70 border border-stone-300 rounded-xl focus:outline-none focus:bg-white focus:border-pink-600"
          />
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateApp(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white btn-primary-gradient disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              Generate New App (5 credits)
            </button>
            {activeProject && (
              <button
                type="button"
                disabled={generating}
                onClick={() => void handleGenerateApp(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-amber-950 bg-amber-100 border border-amber-300 hover:bg-amber-200/80 disabled:opacity-60"
              >
                <Wand2 className="w-3.5 h-3.5 text-amber-800" />
                Build MVP from "{activeProject.title.slice(0, 22)}"
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main 3-Panel Commercial IDE Layout */}
      {loadingApps && apps.length === 0 ? (
        <div className="p-10 bg-white border border-stone-200 rounded-2xl text-center text-sm text-stone-500">
          Loading your Vibe Coding Studio workspace...
        </div>
      ) : !selectedApp ? (
        <div className="p-10 bg-white border border-dashed border-amber-300 rounded-2xl text-center">
          <Layers className="w-8 h-8 text-amber-600 mx-auto" />
          <h2 className="mt-3 text-base font-bold text-stone-900">
            Generate your first interactive application
          </h2>
          <p className="mt-1 text-xs text-stone-600 max-w-md mx-auto">
            Enter a prompt above or click <strong>Build MVP from Active Startup</strong> to
            automatically transform your 8-agent research & architecture into working code.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
          {/* LEFT PANEL: Conversational AI Coding Assistant */}
          <div className="xl:col-span-3 bg-white border border-stone-200 rounded-2xl flex flex-col h-[640px] overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 bg-gradient-to-r from-amber-50/60 to-pink-50/40 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-stone-900">AI Coding Assistant</div>
                <div className="text-[10.5px] text-stone-500">
                  Surgical multi-file edits · 3 credits/turn
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleDeleteApp(selectedApp.id)}
                title="Delete this application"
                className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto thin-scrollbar p-3.5 space-y-3">
              {selectedApp.messages.map((m) => (
                <div
                  key={m.id}
                  className={`p-3 rounded-xl text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-pink-50 border border-pink-200/80 text-stone-900 ml-4'
                      : 'bg-stone-50 border border-stone-200/80 text-stone-800 mr-2'
                  }`}
                >
                  <div className="text-[10px] font-mono font-bold uppercase text-stone-400 mb-1">
                    {m.role === 'user' ? 'Founder' : 'Vibe AI Engineer'}
                  </div>
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.modifiedFiles.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.modifiedFiles.map((fp) => (
                        <button
                          key={fp}
                          type="button"
                          onClick={() => {
                            setSelectedFilePath(fp);
                            setCenterTab('code');
                          }}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white border border-amber-300 text-amber-900 hover:bg-amber-50"
                        >
                          {fp}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3 border-t border-stone-200 bg-stone-50/60 space-y-2">
              <div className="flex flex-wrap gap-1">
                {[
                  'Add pricing calculator modal',
                  'Improve mobile navigation',
                  'Add search & CSV export',
                ].map((quick) => (
                  <button
                    key={quick}
                    type="button"
                    onClick={() => setChatInput(quick)}
                    className="text-[10px] px-2 py-1 rounded-md bg-white border border-stone-200 text-stone-600 hover:border-pink-400 hover:text-pink-800"
                  >
                    {quick}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleChatEdit();
                }}
                className="flex gap-1.5"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask AI to edit code, add a page, or fix a bug..."
                  className="flex-1 px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-pink-600"
                />
                <button
                  type="submit"
                  disabled={sendingChat || chatInput.trim().length < 4}
                  className="px-3 py-2 rounded-xl text-white btn-primary-gradient disabled:opacity-50"
                  aria-label="Send AI edit instruction"
                >
                  {sendingChat ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                </button>
              </form>
            </div>
          </div>

          {/* CENTER PANEL: File Explorer + Code Editor / QA Tests / Version History */}
          <div className="xl:col-span-4 bg-white border border-stone-200 rounded-2xl flex flex-col h-[640px] overflow-hidden">
            {/* Center Tabs */}
            <div className="px-3 py-2 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'code', label: 'Code', icon: FileCode2 },
                    { id: 'tests', label: 'QA Tests', icon: ShieldCheck },
                    { id: 'versions', label: `Versions (${selectedApp.versions.length})`, icon: History },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setCenterTab(t.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        centerTab === t.id
                          ? 'bg-white text-pink-800 border border-pink-200 shadow-2xs'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {centerTab === 'code' && editorDirty && (
                <button
                  type="button"
                  disabled={savingFile}
                  onClick={handleSaveManualFile}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-green-600 text-white hover:bg-green-700"
                >
                  {savingFile ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Save className="w-3 h-3" />
                  )}
                  Save
                </button>
              )}
            </div>

            {centerTab === 'code' && (
              <div className="flex-1 flex flex-col min-h-0">
                {/* Horizontal File Tabs */}
                <div className="px-2.5 py-2 border-b border-stone-200 bg-amber-50/40 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {selectedApp.files.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => setSelectedFilePath(f.path)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-mono whitespace-nowrap transition-colors ${
                        selectedFilePath === f.path
                          ? 'bg-stone-900 text-amber-300 font-semibold'
                          : 'bg-white border border-stone-200 text-stone-700 hover:border-amber-300'
                      }`}
                    >
                      {f.path}
                    </button>
                  ))}
                </div>
                <textarea
                  value={editorContent}
                  onChange={(e) => {
                    setEditorContent(e.target.value);
                    setEditorDirty(true);
                  }}
                  spellCheck={false}
                  aria-label={`Code editor for ${selectedFilePath}`}
                  className="flex-1 w-full p-3.5 font-mono text-[12px] leading-relaxed bg-[#1c1917] text-stone-100 resize-none focus:outline-none thin-scrollbar"
                />
              </div>
            )}

            {centerTab === 'tests' && (
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold text-stone-900">
                    Isolated Static & AST QA Suite
                  </div>
                  <button
                    type="button"
                    disabled={runningTests}
                    onClick={handleRunTests}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-green-600 text-white hover:bg-green-700"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    Re-run QA
                  </button>
                </div>

                {!selectedApp.latestTestReport ? (
                  <p className="text-xs text-stone-500">
                    Click <strong>Test My Application</strong> to run real esbuild syntax, HTML,
                    CSS, JSON, SQL, security, and responsiveness checks.
                  </p>
                ) : (
                  <>
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        selectedApp.latestTestReport.status === 'passed'
                          ? 'bg-green-50 border-green-200 text-green-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      <div className="font-bold">
                        {selectedApp.latestTestReport.passedCount} passed ·{' '}
                        {selectedApp.latestTestReport.failedCount} failed ·{' '}
                        {selectedApp.latestTestReport.warningCount} warnings (
                        {selectedApp.latestTestReport.durationMs}ms)
                      </div>
                      <p className="mt-1">{selectedApp.latestTestReport.summary}</p>
                      {selectedApp.latestTestReport.failedCount > 0 && (
                        <button
                          type="button"
                          disabled={sendingChat}
                          onClick={handleAutoFixFailures}
                          className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-pink-700 text-white font-semibold hover:bg-pink-800"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Auto-Fix Failed Tests with AI
                        </button>
                      )}
                    </div>

                    <div className="space-y-2">
                      {selectedApp.latestTestReport.cases.map((tc) => (
                        <div
                          key={tc.id}
                          className="p-3 rounded-xl border border-stone-200 bg-stone-50/70 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-stone-900">{tc.name}</span>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded ${
                                tc.status === 'passed'
                                  ? 'bg-green-100 text-green-800'
                                  : tc.status === 'failed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-900'
                              }`}
                            >
                              {tc.status}
                            </span>
                          </div>
                          <p className="mt-1 text-stone-600 leading-snug">{tc.details}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {centerTab === 'versions' && (
              <div className="flex-1 overflow-y-auto thin-scrollbar p-4 space-y-2.5">
                {selectedApp.versions.map((ver) => (
                  <div
                    key={ver.id}
                    className="p-3 rounded-xl border border-stone-200 bg-stone-50/60 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-pink-800">
                          v{ver.versionNumber}
                        </span>
                        {ver.versionNumber === selectedApp.activeVersion && (
                          <span className="text-[10px] font-mono bg-green-100 text-green-800 px-1.5 py-0.5 rounded font-bold">
                            ACTIVE
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-semibold text-stone-900 mt-0.5">
                        {ver.summary}
                      </div>
                      <div className="text-[10.5px] text-stone-500 mt-0.5">
                        {ver.files.length} files · {new Date(ver.createdAt).toLocaleString()}
                      </div>
                    </div>
                    {ver.versionNumber !== selectedApp.activeVersion && (
                      <button
                        type="button"
                        onClick={() => void handleRestoreVersion(ver.versionNumber)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white border border-amber-300 text-amber-900 hover:bg-amber-50 shrink-0"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT PANEL: Sandboxed Live Application Preview */}
          <div className="xl:col-span-5 bg-white border border-stone-200 rounded-2xl flex flex-col h-[640px] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-stone-200 bg-stone-50 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-600" />
                <span className="text-xs font-bold text-stone-900">Sandboxed Live Preview</span>
                <span className="text-[10px] font-mono text-stone-500 hidden sm:inline">
                  isolated iframe
                </span>
              </div>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'desktop', icon: Monitor, label: 'Desktop' },
                    { id: 'tablet', icon: Tablet, label: 'Tablet' },
                    { id: 'mobile', icon: Smartphone, label: 'Mobile' },
                  ] as const
                ).map((vp) => {
                  const Icon = vp.icon;
                  return (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => setViewport(vp.id)}
                      title={`${vp.label} viewport`}
                      className={`p-1.5 rounded-lg transition-colors ${
                        viewport === vp.id
                          ? 'bg-pink-100 text-pink-800'
                          : 'text-stone-500 hover:bg-stone-200/70'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPreviewNonce((n) => n + 1)}
                  title="Reload preview"
                  className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-200/70"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-stone-100/90 p-3 flex items-center justify-center overflow-hidden">
              <iframe
                key={`${selectedApp.id}-${selectedApp.activeVersion}-${previewNonce}`}
                title={`Sandboxed live preview of ${selectedApp.name}`}
                sandbox="allow-scripts"
                srcDoc={previewDoc}
                className={`h-full bg-white rounded-xl border border-stone-300 shadow-sm transition-all duration-200 ${
                  viewport === 'mobile'
                    ? 'w-[375px] max-w-full'
                    : viewport === 'tablet'
                      ? 'w-[768px] max-w-full'
                      : 'w-full'
                }`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
