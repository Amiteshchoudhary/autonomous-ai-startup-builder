import {
  CheckCircle2,
  Loader2,
  RefreshCw,
  Save,
  Shield,
  Sliders,
  Users,
  Wallet,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type { AdminOverviewMetrics, SubscriptionPlan, SubscriptionStatus, UserRole } from '../../shared/types';
import {
  fetchAdminOverview,
  refundAdminPayment,
  updateAdminPlan,
  updateAdminUser,
} from '../lib/api';

export function AdminPanelView() {
  const [overview, setOverview] = useState<AdminOverviewMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [planDrafts, setPlanDrafts] = useState<Record<string, SubscriptionPlan>>({});
  const [savingPlanId, setSavingPlanId] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOverview();
      setOverview(data);
      const drafts: Record<string, SubscriptionPlan> = {};
      for (const p of data.plans) {
        drafts[p.id] = { ...p, features: { ...p.features } };
      }
      setPlanDrafts(drafts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin control panel.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleSavePlan = async (planId: string) => {
    const draft = planDrafts[planId];
    if (!draft) return;
    setSavingPlanId(planId);
    setNotice(null);
    try {
      await updateAdminPlan(planId, {
        name: draft.name,
        priceMonthlyInr: draft.priceMonthlyInr,
        priceYearlyInr: draft.priceYearlyInr,
        priceMonthlyUsd: draft.priceMonthlyUsd,
        priceYearlyUsd: draft.priceYearlyUsd,
        monthlyCredits: draft.monthlyCredits,
        maxProjects: draft.maxProjects,
        maxVibeApps: draft.maxVibeApps,
        features: draft.features,
      });
      setNotice(`Saved updated configuration for ${draft.name}. Changes are live immediately.`);
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save plan.');
    } finally {
      setSavingPlanId(null);
    }
  };

  const handleQuickUserUpdate = async (
    userId: string,
    updates: { role?: UserRole; planId?: string; status?: SubscriptionStatus; creditsRemaining?: number },
  ) => {
    setSavingUserId(userId);
    setNotice(null);
    try {
      await updateAdminUser(userId, updates);
      setNotice('Updated user subscription and entitlements.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user.');
    } finally {
      setSavingUserId(null);
    }
  };

  const handleRefund = async (paymentId: string) => {
    try {
      await refundAdminPayment(paymentId);
      setNotice('Payment marked as refunded and invoice status updated.');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund failed.');
    }
  };

  if (loading) {
    return (
      <div className="p-10 bg-white border border-stone-200 rounded-2xl text-center text-sm text-stone-500">
        Loading Admin Control Panel...
      </div>
    );
  }

  if (error || !overview) {
    return (
      <div className="p-6 bg-rose-50 border border-rose-200 rounded-2xl text-sm text-rose-900">
        {error || 'Admin overview unavailable.'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="premium-card rounded-2xl overflow-hidden">
        <div className="h-[3.5px] w-full indian-accent-strip" />
        <div className="p-5 sm:p-6 hero-indian-surface flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-green-800 bg-green-50 border border-green-200 px-2.5 py-0.5 rounded-md">
              <Shield className="w-3.5 h-3.5" />
              Role-Based Admin Control Panel · Privacy-Safe Telemetry
            </div>
            <h1 className="mt-2 font-editorial text-2xl font-bold text-stone-900">
              Platform Administration, Pricing & Revenue
            </h1>
            <p className="mt-1 text-xs text-stone-600">
              Configure subscription pricing, AI credit quotas, user entitlements, and billing ledger live. Private user source code and merchant secrets are never exposed here.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-amber-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh Metrics
          </button>
        </div>

        {/* KPI Bar */}
        <div className="border-t border-amber-200/70 bg-white grid grid-cols-2 lg:grid-cols-6 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
          {[
            { label: 'Total Users', val: overview.totalUsers },
            { label: 'Active Paid Subs', val: overview.activePaidSubscriptions },
            { label: 'Revenue (INR)', val: `₹${overview.totalRevenueInr.toLocaleString('en-IN')}` },
            { label: 'Revenue (USD)', val: `$${overview.totalRevenueUsd.toLocaleString('en-US')}` },
            { label: 'Projects / Apps', val: `${overview.totalProjects} / ${overview.totalVibeApps}` },
            { label: 'Credits Used', val: overview.totalCreditsConsumed.toLocaleString() },
          ].map((k) => (
            <div key={k.label} className="p-4">
              <div className="text-[11px] text-stone-500 font-medium">{k.label}</div>
              <div className="mt-0.5 text-lg font-bold font-mono text-stone-900">{k.val}</div>
            </div>
          ))}
        </div>
      </section>

      {notice && (
        <div className="px-4 py-3 rounded-xl bg-green-50 border border-green-200 text-xs font-medium text-green-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-green-700" />
          {notice}
        </div>
      )}

      {/* Configurable Subscription Plans Editor */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-pink-700" />
          Configurable Subscription Plans (Live SQLite Pricing & Limits)
        </h2>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {overview.plans.map((p) => {
            const draft = planDrafts[p.id] || p;
            return (
              <div key={p.id} className="p-4 rounded-xl border border-stone-200 bg-stone-50/50 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-mono uppercase text-stone-500">{p.slug}</span>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...draft, name: e.target.value },
                        }))
                      }
                      className="block mt-0.5 text-sm font-bold text-stone-900 bg-white border border-stone-300 rounded-lg px-2.5 py-1"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={savingPlanId === p.id}
                    onClick={() => handleSavePlan(p.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white btn-primary-gradient disabled:opacity-60"
                  >
                    {savingPlanId === p.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Save Plan
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                  <label className="block">
                    <span className="text-[10.5px] text-stone-500">Monthly ₹ (INR)</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.priceMonthlyInr}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...draft, priceMonthlyInr: Number(e.target.value) || 0 },
                        }))
                      }
                      className="mt-0.5 w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-stone-500">Monthly $ (USD)</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.priceMonthlyUsd}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...draft, priceMonthlyUsd: Number(e.target.value) || 0 },
                        }))
                      }
                      className="mt-0.5 w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-stone-500">AI Credits / mo</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.monthlyCredits}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...draft, monthlyCredits: Number(e.target.value) || 0 },
                        }))
                      }
                      className="mt-0.5 w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-stone-500">Max Projects</span>
                    <input
                      type="number"
                      min={1}
                      value={draft.maxProjects}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...draft, maxProjects: Number(e.target.value) || 1 },
                        }))
                      }
                      className="mt-0.5 w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10.5px] text-stone-500">Max Vibe Apps</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.maxVibeApps}
                      onChange={(e) =>
                        setPlanDrafts((prev) => ({
                          ...prev,
                          [p.id]: { ...draft, maxVibeApps: Number(e.target.value) || 0 },
                        }))
                      }
                      className="mt-0.5 w-full px-2.5 py-1.5 bg-white border border-stone-300 rounded-lg font-mono"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Users & Entitlements Management */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Users className="w-4 h-4 text-green-700" />
          Registered Users & Subscriptions ({overview.users.length})
        </h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-[11px] font-mono text-stone-500 uppercase">
                <th className="py-2 pr-3">Founder</th>
                <th className="py-2 pr-3">Role</th>
                <th className="py-2 pr-3">Plan</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3">Credits</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {overview.users.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-stone-900">{u.name}</div>
                    <div className="text-[11px] text-stone-500">{u.email}</div>
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded font-mono text-[10.5px] font-bold uppercase ${
                        u.role === 'admin'
                          ? 'bg-pink-100 text-pink-800'
                          : 'bg-stone-100 text-stone-700'
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <select
                      aria-label={`Plan for ${u.email}`}
                      value={overview.plans.find((pl) => pl.slug === u.planSlug)?.id || 'plan_free'}
                      disabled={savingUserId === u.id}
                      onChange={(e) => handleQuickUserUpdate(u.id, { planId: e.target.value })}
                      className="px-2 py-1 bg-white border border-stone-300 rounded text-xs"
                    >
                      {overview.plans.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 pr-3 font-mono uppercase text-[11px]">{u.subscriptionStatus}</td>
                  <td className="py-2.5 pr-3 font-mono font-bold">
                    {u.creditsRemaining} / {u.creditsTotal}
                  </td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      disabled={savingUserId === u.id}
                      onClick={() =>
                        handleQuickUserUpdate(u.id, { creditsRemaining: u.creditsRemaining + 100 })
                      }
                      className="px-2.5 py-1 rounded-md bg-amber-50 border border-amber-300 text-amber-900 font-semibold hover:bg-amber-100"
                    >
                      +100 Credits
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Payments & Refund Controls */}
      <section className="bg-white border border-stone-200 rounded-2xl p-5">
        <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
          <Wallet className="w-4 h-4 text-amber-700" />
          Platform Payment Ledger ({overview.recentPayments.length})
        </h2>
        {overview.recentPayments.length === 0 ? (
          <p className="mt-3 text-xs text-stone-500">No payments processed yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-[11px] font-mono text-stone-500 uppercase">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Refund</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {overview.recentPayments.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 pr-3 text-stone-700">{tx.userEmail || tx.userId.slice(0, 8)}</td>
                    <td className="py-2 pr-3 font-semibold text-stone-900">{tx.planName}</td>
                    <td className="py-2 pr-3 font-mono">
                      {tx.currency === 'INR' ? `₹${tx.amountInr}` : `$${tx.amountUsd}`}
                    </td>
                    <td className="py-2 pr-3 font-mono uppercase text-[11px]">{tx.status}</td>
                    <td className="py-2">
                      {tx.status === 'verified' ? (
                        <button
                          type="button"
                          onClick={() => handleRefund(tx.id)}
                          className="px-2.5 py-1 rounded bg-rose-50 border border-rose-200 text-rose-800 font-semibold hover:bg-rose-100"
                        >
                          Mark Refunded
                        </button>
                      ) : (
                        <span className="text-stone-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
