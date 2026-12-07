import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  CreditCard,
  Download,
  ExternalLink,
  Globe,
  Loader2,
  Lock,
  Palette,
  Rocket,
  RotateCcw,
  Save,
  ShieldCheck,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  AuthUser,
  BusinessBrandingConfig,
  CustomerLaunchWorkspace,
  DeploymentRecord,
  GeneratedApp,
  NavSection,
  StartupProjectDetail,
} from '../../shared/types';
import {
  ApiError,
  createAppDeployment,
  downloadVibeAppZip,
  fetchLaunchWorkspace,
  fetchVibeApps,
  generateLaunchBranding,
  rollbackAppDeployment,
  runBusinessGatewaySandboxTest,
  saveBusinessPaymentGateway,
  saveLaunchBranding,
  saveLaunchChecklist,
} from '../lib/api';

interface LaunchCenterViewProps {
  currentUser: AuthUser | null;
  activeProject: StartupProjectDetail | null;
  onRequireAuth: (reason?: string) => void;
  onNavigate: (section: NavSection) => void;
  onUserUpdated: (user: AuthUser) => void;
}

type LaunchTab = 'branding' | 'deploy' | 'gateway' | 'operations' | 'checklist';

export function LaunchCenterView({
  currentUser,
  activeProject,
  onRequireAuth,
  onNavigate,
  onUserUpdated,
}: LaunchCenterViewProps) {
  const [tab, setTab] = useState<LaunchTab>('branding');
  const [workspace, setWorkspace] = useState<CustomerLaunchWorkspace | null>(null);
  const [apps, setApps] = useState<GeneratedApp[]>([]);
  const [loading, setLoading] = useState(false);

  // Branding draft
  const [brandingDraft, setBrandingDraft] = useState<BusinessBrandingConfig | null>(null);
  const [generatingBrand, setGeneratingBrand] = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);

  // Customer's OWN Isolated Business Payment Gateway draft
  const [gwProvider, setGwProvider] = useState<'razorpay' | 'stripe' | 'none'>('razorpay');
  const [gwMode, setGwMode] = useState<'sandbox' | 'live'>('sandbox');
  const [gwMerchantName, setGwMerchantName] = useState('');
  const [gwPublicKey, setGwPublicKey] = useState('');
  const [gwSecretKey, setGwSecretKey] = useState('');
  const [gwWebhookReady, setGwWebhookReady] = useState(true);
  const [savingGw, setSavingGw] = useState(false);
  const [testingGw, setTestingGw] = useState(false);

  // Cloud Deployment state
  const [selectedAppId, setSelectedAppId] = useState('');
  const [deployProvider, setDeployProvider] = useState<DeploymentRecord['provider']>('vercel');
  const [deployEnv, setDeployEnv] = useState<'preview' | 'production'>('production');
  const [customDomain, setCustomDomain] = useState('');
  const [envKeysText, setEnvKeysText] = useState('DATABASE_URL, PAYMENT_WEBHOOK_SECRET');
  const [confirmedPublish, setConfirmedPublish] = useState(false);
  const [deploying, setDeploying] = useState(false);

  const [banner, setBanner] = useState<{
    type: 'success' | 'error';
    text: string;
    upgradeRequired?: boolean;
  } | null>(null);

  const loadWorkspace = useCallback(async () => {
    if (!currentUser || !activeProject) return;
    if (!currentUser.subscription.features.canUseLaunchCenter) return;
    setLoading(true);
    try {
      const [ws, appList] = await Promise.all([
        fetchLaunchWorkspace(activeProject.id),
        fetchVibeApps(),
      ]);
      setWorkspace(ws);
      setBrandingDraft(ws.branding);
      setGwProvider(ws.businessGateway.provider === 'none' ? 'razorpay' : ws.businessGateway.provider);
      setGwMode(ws.businessGateway.mode);
      setGwMerchantName(ws.businessGateway.merchantName || activeProject.title);
      setGwWebhookReady(ws.businessGateway.webhookConfigured);
      setApps(appList);
      if (appList.length > 0 && !selectedAppId) {
        setSelectedAppId(appList[0].id);
      }
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load Launch Center.',
        upgradeRequired: err instanceof ApiError ? err.upgradeRequired : false,
      });
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id, currentUser?.subscription.features.canUseLaunchCenter, activeProject?.id, selectedAppId]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleGenerateBrand = async () => {
    if (!activeProject || !currentUser) return;
    setGeneratingBrand(true);
    setBanner(null);
    try {
      const res = await generateLaunchBranding(activeProject.id);
      setWorkspace(res.workspace);
      setBrandingDraft(res.workspace.branding);
      onUserUpdated({ ...currentUser, subscription: res.subscription });
      setBanner({
        type: 'success',
        text: `Generated commercial brand kit for ${res.workspace.branding.businessName}.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Branding generation failed.',
        upgradeRequired: err instanceof ApiError ? err.upgradeRequired : false,
      });
    } finally {
      setGeneratingBrand(false);
    }
  };

  const handleSaveBrand = async () => {
    if (!activeProject || !brandingDraft) return;
    setSavingBrand(true);
    try {
      const ws = await saveLaunchBranding(activeProject.id, brandingDraft);
      setWorkspace(ws);
      setBanner({ type: 'success', text: 'Brand identity saved.' });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Save failed.' });
    } finally {
      setSavingBrand(false);
    }
  };

  const handleSaveGateway = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;
    setSavingGw(true);
    setBanner(null);
    try {
      const ws = await saveBusinessPaymentGateway(activeProject.id, {
        provider: gwProvider,
        mode: gwMode,
        merchantName: gwMerchantName,
        publicKey: gwPublicKey || undefined,
        secretKey: gwSecretKey || undefined,
        webhookConfigured: gwWebhookReady,
      });
      setWorkspace(ws);
      setGwPublicKey('');
      setGwSecretKey('');
      setBanner({
        type: 'success',
        text: 'Saved isolated business payment gateway credentials (secret encrypted with AES-256-GCM; never mixed with SaaS billing).',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Failed to save gateway.' });
    } finally {
      setSavingGw(false);
    }
  };

  const handleTestGatewaySandbox = async () => {
    if (!activeProject) return;
    setTestingGw(true);
    setBanner(null);
    try {
      const res = await runBusinessGatewaySandboxTest(activeProject.id);
      setWorkspace(res.workspace);
      setBanner({ type: 'success', text: res.message });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Sandbox test failed.',
      });
    } finally {
      setTestingGw(false);
    }
  };

  const handleToggleChecklist = async (itemId: string) => {
    if (!activeProject || !workspace) return;
    const next = workspace.checklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item,
    );
    setWorkspace({ ...workspace, checklist: next });
    try {
      const updated = await saveLaunchChecklist(activeProject.id, next);
      setWorkspace(updated);
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Checklist save failed.' });
    }
  };

  const handleDeploy = async () => {
    if (!currentUser || !selectedAppId) return;
    setDeploying(true);
    setBanner(null);
    try {
      const envKeys = envKeysText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await createAppDeployment({
        appId: selectedAppId,
        provider: deployProvider,
        environment: deployEnv,
        customDomain: customDomain.trim() || undefined,
        envKeys,
        confirmedByUser: confirmedPublish,
      });
      onUserUpdated({ ...currentUser, subscription: res.subscription });
      await loadWorkspace();
      setConfirmedPublish(false);
      setBanner({
        type: res.deployment.status === 'failed' ? 'error' : 'success',
        text:
          res.deployment.status === 'deployed'
            ? `Published live at ${res.deployment.productionUrl || res.deployment.previewUrl}`
            : res.deployment.status === 'pending_confirmation'
              ? 'Deployment prepared. Check the confirmation checkbox to authorize publishing.'
              : 'Deployment bundle verified! Connect your hosting API token in Settings > Secrets for direct API publish, or download the production ZIP below.',
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Deployment failed.',
        upgradeRequired: err instanceof ApiError ? err.upgradeRequired : false,
      });
    } finally {
      setDeploying(false);
    }
  };

  const handleRollback = async (depId: string) => {
    try {
      await rollbackAppDeployment(depId);
      await loadWorkspace();
      setBanner({ type: 'success', text: 'Deployment marked as rolled back.' });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Rollback failed.' });
    }
  };

  if (!currentUser) {
    return (
      <div className="premium-card rounded-2xl p-8 text-center">
        <Rocket className="w-8 h-8 text-pink-700 mx-auto" />
        <h1 className="mt-3 font-editorial text-2xl font-bold text-stone-900">
          Business Launch Center
        </h1>
        <p className="mt-1.5 text-sm text-stone-600 max-w-md mx-auto">
          Sign in to configure AI branding, connect your own isolated business payment gateway,
          review launch readiness, and deploy your Vibe Studio apps.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth('Sign in to access Business Launch Center.')}
          className="mt-4 px-5 py-2.5 rounded-xl text-sm font-semibold text-white btn-primary-gradient"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  if (!currentUser.subscription.features.canUseLaunchCenter) {
    return (
      <div className="premium-card rounded-2xl p-8 text-center">
        <Lock className="w-8 h-8 text-amber-700 mx-auto" />
        <h1 className="mt-3 font-editorial text-2xl font-bold text-stone-900">
          Upgrade to Unlock Business Launch Center
        </h1>
        <p className="mt-1.5 text-sm text-stone-600 max-w-md mx-auto">
          AI Branding Studio, Isolated Customer Payment Gateway setup, and Cloud Deployment are
          available on Starter, Pro Builder, and Founder plans.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="mt-4 px-5 py-2.5 rounded-xl text-sm font-semibold text-white btn-primary-gradient"
        >
          Upgrade Plan
        </button>
      </div>
    );
  }

  if (!activeProject) {
    return (
      <div className="premium-card rounded-2xl p-8 text-center">
        <h2 className="text-lg font-bold text-stone-900">Select or create a startup project first</h2>
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="mt-4 px-5 py-2 rounded-xl text-xs font-semibold text-white btn-primary-gradient"
        >
          Create Startup Project
        </button>
      </div>
    );
  }

  const completedChecks = workspace?.checklist.filter((c) => c.completed).length ?? 0;
  const totalChecks = workspace?.checklist.length ?? 6;
  const readinessPct = Math.round((completedChecks / Math.max(1, totalChecks)) * 100);

  return (
    <div className="space-y-4">
      <section className="premium-card rounded-2xl overflow-hidden">
        <div className="h-[3.5px] w-full indian-accent-strip" />
        <div className="p-5 sm:p-6 hero-indian-surface flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-green-800 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-md">
              <Rocket className="w-3.5 h-3.5" />
              Business Launch Center · {activeProject.title}
            </div>
            <h1 className="mt-2 font-editorial text-2xl font-bold text-stone-900">
              Brand, Monetize & Deploy Your Real Business
            </h1>
            <p className="mt-1 text-xs text-stone-600">
              Launch readiness: <strong className="text-stone-900">{readinessPct}%</strong> ({completedChecks}/{totalChecks} items verified)
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'branding', label: 'A. AI Branding', icon: Palette },
                { id: 'deploy', label: 'B. Cloud Deploy', icon: CloudUpload },
                { id: 'gateway', label: 'C. Business Payments', icon: CreditCard },
                { id: 'operations', label: 'D. Operations', icon: Building2 },
                { id: 'checklist', label: `E. Checklist (${readinessPct}%)`, icon: ClipboardCheck },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                    tab === t.id
                      ? 'bg-pink-700 text-white shadow-xs'
                      : 'bg-white border border-stone-200 text-stone-700 hover:bg-amber-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {banner && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
            banner.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{banner.text}</span>
          {banner.upgradeRequired && (
            <button
              type="button"
              onClick={() => onNavigate('billing')}
              className="px-3 py-1 rounded-lg bg-pink-700 text-white font-semibold"
            >
              Upgrade to Pro Builder
            </button>
          )}
        </div>
      )}

      {loading || !workspace ? (
        <div className="p-10 bg-white border border-stone-200 rounded-2xl text-center text-sm text-stone-500">
          Loading Launch Center workspace...
        </div>
      ) : (
        <>
          {/* TAB A: AI BRANDING STUDIO */}
          {tab === 'branding' && brandingDraft && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-stone-900">Brand Identity & Copy Kit</h2>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={generatingBrand}
                      onClick={handleGenerateBrand}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-100 border border-amber-300 text-amber-950 hover:bg-amber-200/70"
                    >
                      {generatingBrand ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      Generate with AI (2 credits)
                    </button>
                    <button
                      type="button"
                      disabled={savingBrand}
                      onClick={handleSaveBrand}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white btn-primary-gradient"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="block">
                    <span className="font-semibold text-stone-700">Business Name</span>
                    <input
                      type="text"
                      value={brandingDraft.businessName}
                      onChange={(e) =>
                        setBrandingDraft({ ...brandingDraft, businessName: e.target.value })
                      }
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-stone-700">Tagline</span>
                    <input
                      type="text"
                      value={brandingDraft.tagline}
                      onChange={(e) =>
                        setBrandingDraft({ ...brandingDraft, tagline: e.target.value })
                      }
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="font-semibold text-stone-700">Hero Headline</span>
                    <input
                      type="text"
                      value={brandingDraft.heroHeadline}
                      onChange={(e) =>
                        setBrandingDraft({ ...brandingDraft, heroHeadline: e.target.value })
                      }
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="font-semibold text-stone-700">Hero Subheadline</span>
                    <textarea
                      rows={2}
                      value={brandingDraft.heroSubheadline}
                      onChange={(e) =>
                        setBrandingDraft({ ...brandingDraft, heroSubheadline: e.target.value })
                      }
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="font-semibold text-stone-700">Logo Concept</span>
                    <input
                      type="text"
                      value={brandingDraft.logoConcept}
                      onChange={(e) =>
                        setBrandingDraft({ ...brandingDraft, logoConcept: e.target.value })
                      }
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-3 gap-3 text-xs">
                  {(
                    [
                      ['primaryColor', 'Primary'],
                      ['secondaryColor', 'Secondary'],
                      ['accentColor', 'Accent'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="block">
                      <span className="font-semibold text-stone-700">{label} Color</span>
                      <div className="mt-1 flex items-center gap-2 border border-stone-300 rounded-lg p-1.5">
                        <input
                          type="color"
                          value={brandingDraft[field]}
                          onChange={(e) =>
                            setBrandingDraft({ ...brandingDraft, [field]: e.target.value })
                          }
                          className="w-7 h-7 rounded cursor-pointer border-0"
                        />
                        <span className="font-mono text-[11px]">{brandingDraft[field]}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Live Brand Card Preview */}
              <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-mono uppercase text-stone-400">
                    Live Landing Preview
                  </div>
                  <div
                    className="mt-3 rounded-xl p-5 border border-stone-200"
                    style={{
                      background: `linear-gradient(135deg, ${brandingDraft.primaryColor}14, #ffffff 55%, ${brandingDraft.accentColor}14)`,
                    }}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm"
                        style={{ backgroundColor: brandingDraft.primaryColor }}
                      >
                        {brandingDraft.businessName.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-stone-900">
                          {brandingDraft.businessName}
                        </div>
                        <div className="text-[11px] text-stone-600">{brandingDraft.tagline}</div>
                      </div>
                    </div>
                    <h3 className="mt-4 text-xl font-bold text-stone-900 leading-tight">
                      {brandingDraft.heroHeadline}
                    </h3>
                    <p className="mt-2 text-xs text-stone-700 leading-relaxed">
                      {brandingDraft.heroSubheadline}
                    </p>
                    <ul className="mt-3 space-y-1.5">
                      {brandingDraft.valueBullets.map((b) => (
                        <li key={b} className="text-xs text-stone-800 flex items-start gap-1.5">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0 mt-0.5"
                            style={{ color: brandingDraft.secondaryColor }}
                          />
                          {b}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div className="mt-4 text-[11px] text-stone-500">
                  Typography: <strong>{brandingDraft.typographyHeading}</strong> /{' '}
                  <strong>{brandingDraft.typographyBody}</strong>
                </div>
              </div>
            </div>
          )}

          {/* TAB B: REAL-TIME CLOUD DEPLOYMENT */}
          {tab === 'deploy' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5 space-y-4">
                <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                  <CloudUpload className="w-4 h-4 text-pink-700" />
                  Deploy Vibe Studio Application
                </h2>

                {apps.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
                    No Vibe Studio application exists yet. Generate an app in{' '}
                    <button
                      type="button"
                      onClick={() => onNavigate('vibe_studio')}
                      className="underline font-bold"
                    >
                      AI Vibe Coding Studio
                    </button>{' '}
                    first.
                  </div>
                ) : (
                  <div className="space-y-3 text-xs">
                    <label className="block">
                      <span className="font-semibold text-stone-700">Application to Deploy</span>
                      <select
                        value={selectedAppId}
                        onChange={(e) => setSelectedAppId(e.target.value)}
                        className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                      >
                        {apps.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name} (v{a.activeVersion} · {a.files.length} files)
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="block">
                        <span className="font-semibold text-stone-700">Cloud Hosting Provider</span>
                        <select
                          value={deployProvider}
                          onChange={(e) =>
                            setDeployProvider(e.target.value as DeploymentRecord['provider'])
                          }
                          className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                        >
                          <option value="vercel">Vercel (API v13)</option>
                          <option value="netlify">Netlify</option>
                          <option value="render">Render</option>
                          <option value="railway">Railway</option>
                          <option value="gcp_cloud_run">Google Cloud Run</option>
                        </select>
                      </label>
                      <label className="block">
                        <span className="font-semibold text-stone-700">Target Environment</span>
                        <select
                          value={deployEnv}
                          onChange={(e) =>
                            setDeployEnv(e.target.value === 'preview' ? 'preview' : 'production')
                          }
                          className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                        >
                          <option value="production">Production</option>
                          <option value="preview">Staging / Preview</option>
                        </select>
                      </label>
                    </div>

                    <label className="block">
                      <span className="font-semibold text-stone-700">
                        Custom Domain (Optional — SSL auto-provisioned by host)
                      </span>
                      <input
                        type="text"
                        value={customDomain}
                        onChange={(e) => setCustomDomain(e.target.value)}
                        placeholder="app.yourstartup.com"
                        className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                      />
                    </label>

                    <label className="block">
                      <span className="font-semibold text-stone-700">
                        Environment Variable Keys Required at Host (Names Only)
                      </span>
                      <input
                        type="text"
                        value={envKeysText}
                        onChange={(e) => setEnvKeysText(e.target.value)}
                        className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                      />
                    </label>

                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/80 border border-amber-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={confirmedPublish}
                        onChange={(e) => setConfirmedPublish(e.target.checked)}
                        className="mt-0.5 accent-pink-700"
                      />
                      <span className="text-xs text-stone-800">
                        <strong>Explicit Publishing Confirmation:</strong> I confirm this build has
                        passed QA checks and authorize publishing to{' '}
                        <span className="font-mono uppercase">{deployProvider}</span> (2 credits).
                      </span>
                    </label>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={deploying}
                        onClick={handleDeploy}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold text-white btn-primary-gradient disabled:opacity-60"
                      >
                        {deploying ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Rocket className="w-3.5 h-3.5" />
                        )}
                        {confirmedPublish ? 'Publish Deployment Now' : 'Prepare Deployment Plan'}
                      </button>

                      {selectedAppId && (
                        <button
                          type="button"
                          onClick={() => void downloadVibeAppZip(selectedAppId, 'production-bundle.zip')}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-white border border-stone-300 text-stone-800 hover:bg-amber-50"
                        >
                          <Download className="w-3.5 h-3.5 text-amber-700" />
                          Download Production ZIP
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Deployment History & Logs */}
              <div className="lg:col-span-6 bg-white border border-stone-200 rounded-2xl p-5">
                <h2 className="text-sm font-bold text-stone-900">
                  Deployment Audit History ({workspace.deployments.length})
                </h2>
                {workspace.deployments.length === 0 ? (
                  <p className="mt-4 text-xs text-stone-500">
                    No deployments recorded yet. Confirm and publish on the left to generate a
                    tracked release.
                  </p>
                ) : (
                  <div className="mt-3 space-y-3 max-h-[420px] overflow-y-auto thin-scrollbar pr-1">
                    {workspace.deployments.map((dep) => (
                      <div
                        key={dep.id}
                        className="p-3.5 rounded-xl border border-stone-200 bg-stone-50/70 text-xs space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold uppercase text-stone-900">
                              {dep.provider}
                            </span>
                            <span className="text-stone-500">· {dep.environment}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                                dep.status === 'deployed'
                                  ? 'bg-green-100 text-green-800'
                                  : dep.status === 'configuration_required'
                                    ? 'bg-amber-100 text-amber-900'
                                    : dep.status === 'rolled_back'
                                      ? 'bg-stone-200 text-stone-700'
                                      : 'bg-pink-100 text-pink-800'
                              }`}
                            >
                              {dep.status}
                            </span>
                          </div>
                          {dep.status !== 'rolled_back' && (
                            <button
                              type="button"
                              onClick={() => void handleRollback(dep.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 hover:text-rose-700"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Rollback
                            </button>
                          )}
                        </div>

                        {(dep.productionUrl || dep.previewUrl) && (
                          <a
                            href={dep.productionUrl || dep.previewUrl || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-pink-700 font-semibold hover:underline"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            {dep.productionUrl || dep.previewUrl}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}

                        <div className="bg-stone-900 text-stone-200 rounded-lg p-2.5 font-mono text-[10.5px] space-y-1">
                          {dep.logs.map((line, i) => (
                            <div key={i}>{line}</div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB C: ISOLATED CUSTOMER BUSINESS PAYMENT GATEWAY (MODULE 8C) */}
          {tab === 'gateway' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form
                onSubmit={handleSaveGateway}
                className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-5 space-y-4"
              >
                <div className="p-3 rounded-xl bg-green-50 border border-green-200 text-xs text-green-950 flex items-start gap-2">
                  <ShieldCheck className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
                  <span>
                    <strong>Strict Billing Isolation:</strong> Credentials saved here belong{' '}
                    <em>exclusively to your startup&apos;s own end-customers</em> and are stored
                    encrypted per project. They are completely separated from your platform SaaS
                    subscription billing.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="block">
                    <span className="font-semibold text-stone-700">Your Merchant Gateway</span>
                    <select
                      value={gwProvider}
                      onChange={(e) =>
                        setGwProvider(e.target.value as 'razorpay' | 'stripe' | 'none')
                      }
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="razorpay">Razorpay (UPI / Cards / India)</option>
                      <option value="stripe">Stripe (Global Cards & Subscriptions)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-stone-700">Environment Mode</span>
                    <select
                      value={gwMode}
                      onChange={(e) => setGwMode(e.target.value === 'live' ? 'live' : 'sandbox')}
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg bg-white"
                    >
                      <option value="sandbox">Sandbox / Test Mode (Recommended First)</option>
                      <option value="live">Live Production Mode</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="font-semibold text-stone-700">Merchant Business Name</span>
                    <input
                      type="text"
                      value={gwMerchantName}
                      onChange={(e) => setGwMerchantName(e.target.value)}
                      placeholder="Your Startup Pvt. Ltd."
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-stone-700">
                      Public Key / Key ID{' '}
                      {workspace.businessGateway.publicKeyMasked &&
                        `(Saved: ${workspace.businessGateway.publicKeyMasked})`}
                    </span>
                    <input
                      type="text"
                      value={gwPublicKey}
                      onChange={(e) => setGwPublicKey(e.target.value)}
                      placeholder={gwProvider === 'razorpay' ? 'rzp_test_xxxxxxxx' : 'pk_test_xxxxxxxx'}
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="font-semibold text-stone-700">
                      Secret Key{' '}
                      {workspace.businessGateway.hasSecretConfigured && '(Encrypted on Server)'}
                    </span>
                    <input
                      type="password"
                      value={gwSecretKey}
                      onChange={(e) => setGwSecretKey(e.target.value)}
                      placeholder="Encrypted with AES-256-GCM"
                      className="mt-1 w-full px-3 py-2 border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={savingGw}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white btn-primary-gradient"
                  >
                    {savingGw ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    Save Merchant Gateway
                  </button>
                  <button
                    type="button"
                    disabled={testingGw}
                    onClick={handleTestGatewaySandbox}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-green-50 border border-green-300 text-green-900 hover:bg-green-100"
                  >
                    {testingGw ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    Run Isolated Sandbox Verification Test
                  </button>
                </div>
              </form>

              <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5 space-y-3 text-xs">
                <h3 className="text-sm font-bold text-stone-900">Gateway Verification Status</h3>
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-stone-500">Provider</span>
                    <span className="font-mono font-bold uppercase text-stone-900">
                      {workspace.businessGateway.provider}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Secret Stored</span>
                    <span className="font-semibold text-green-700">
                      {workspace.businessGateway.hasSecretConfigured ? 'AES-256-GCM Encrypted' : 'Not set'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-stone-500">Sandbox Handshake</span>
                    <span
                      className={`font-mono font-bold uppercase ${
                        workspace.businessGateway.lastSandboxTestStatus === 'verified'
                          ? 'text-green-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {workspace.businessGateway.lastSandboxTestStatus}
                    </span>
                  </div>
                  {workspace.businessGateway.lastSandboxOrderId && (
                    <div className="flex justify-between">
                      <span className="text-stone-500">Verified Order ID</span>
                      <span className="font-mono text-pink-800">
                        {workspace.businessGateway.lastSandboxOrderId}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                  <div className="font-bold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                    Webhook Setup Guide
                  </div>
                  <p className="text-stone-700 leading-relaxed">
                    Point your {gwProvider.toUpperCase()} merchant webhook to your deployed
                    app&apos;s <code className="font-mono">/api/webhooks/{gwProvider}</code>{' '}
                    endpoint and verify HMAC-SHA256 signatures before fulfilling customer orders.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB D: BUSINESS OPERATIONS */}
          {tab === 'operations' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  title: 'Pricing & Monetization Rollout',
                  points: [
                    `Active business model: ${activeProject.businessModel}`,
                    'Launch with 1 free/trial tier + 2 paid tiers (Monthly & Annual with 20% discount).',
                    'Track conversion rate from first landing visit to activated checkout.',
                  ],
                },
                {
                  title: 'Customer Onboarding & Support',
                  points: [
                    `Configure support@${(brandingDraft?.businessName || 'startup').toLowerCase().replace(/[^a-z0-9]/g, '')}.com`,
                    'Send automated welcome checklist within 60 seconds of signup.',
                    'Embed clear refund & SLA terms before accepting live UPI/card charges.',
                  ],
                },
                {
                  title: 'Growth Analytics & Compliance',
                  points: [
                    'Verify Privacy Policy, Terms of Service, and Cookie Consent pages.',
                    'Set up uptime alerts and daily database backups before public Product Hunt launch.',
                    'Monitor customer churn, activation funnel, and NPS weekly.',
                  ],
                },
              ].map((card) => (
                <div key={card.title} className="bg-white border border-stone-200 rounded-2xl p-5">
                  <h3 className="text-sm font-bold text-stone-900">{card.title}</h3>
                  <ul className="mt-3 space-y-2 text-xs text-stone-700">
                    {card.points.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {/* TAB E: LAUNCH READINESS CHECKLIST */}
          {tab === 'checklist' && (
            <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-stone-900">
                  Commercial Go-Live Checklist ({completedChecks}/{totalChecks})
                </h2>
                <span className="text-xs font-mono font-bold text-green-700">{readinessPct}% Ready</span>
              </div>
              <div className="divide-y divide-stone-100">
                {workspace.checklist.map((item) => (
                  <label
                    key={item.id}
                    className="py-3 flex items-start gap-3 cursor-pointer hover:bg-amber-50/40 px-2 rounded-lg transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={item.completed}
                      onChange={() => void handleToggleChecklist(item.id)}
                      className="mt-1 accent-green-600 w-4 h-4"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            item.completed ? 'line-through text-stone-400' : 'text-stone-900'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600">
                          {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-stone-500 mt-0.5">{item.guidance}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
