import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  FileText,
  IndianRupee,
  Loader2,
  Lock,
  Receipt,
  ShieldCheck,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import type {
  AuthUser,
  BillingCycle,
  InvoiceRecord,
  PaymentProvider,
  PaymentTransaction,
  SubscriptionPlan,
  UsageSummary,
} from '../../shared/types';
import type { CheckoutOrderResponse } from '../lib/api';
import {
  cancelBillingSubscription,
  createBillingCheckout,
  fetchBillingInvoices,
  fetchBillingTransactions,
  fetchSubscriptionPlans,
  fetchUsageSummary,
  verifyBillingPayment,
} from '../lib/api';

interface BillingPlansViewProps {
  currentUser: AuthUser | null;
  onRequireAuth: (reason?: string) => void;
  onUserUpdated: (user: AuthUser) => void;
}

export function BillingPlansView({
  currentUser,
  onRequireAuth,
  onUserUpdated,
}: BillingPlansViewProps) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [gateways, setGateways] = useState({ razorpayLive: false, stripeLive: false });
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const [preferredProvider, setPreferredProvider] = useState<PaymentProvider>('razorpay');
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [usage, setUsage] = useState<UsageSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);
  const [pendingCheckout, setPendingCheckout] = useState<{
    order: CheckoutOrderResponse;
    plan: SubscriptionPlan;
  } | null>(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('upi');
  const [verifying, setVerifying] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const plansRes = await fetchSubscriptionPlans();
      setPlans(plansRes.plans);
      setGateways(plansRes.gateways);

      if (currentUser) {
        const [txList, invList, usageRes] = await Promise.all([
          fetchBillingTransactions(),
          fetchBillingInvoices(),
          fetchUsageSummary(),
        ]);
        setTransactions(txList);
        setInvoices(invList);
        setUsage(usageRes.usage);
        onUserUpdated({ ...currentUser, subscription: usageRes.subscription });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load billing details.',
      });
    } finally {
      setLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleSelectPlan = async (plan: SubscriptionPlan) => {
    if (!currentUser) {
      onRequireAuth(`Sign in or create an account to subscribe to ${plan.name}.`);
      return;
    }
    setStatusMessage(null);
    setProcessingPlanId(plan.id);
    try {
      const order = await createBillingCheckout({
        planId: plan.id,
        billingCycle,
        currency,
        provider: preferredProvider,
        paymentMethod: selectedPaymentMethod,
      });

      if (plan.slug === 'free') {
        onUserUpdated({ ...currentUser, subscription: order.subscription });
        setStatusMessage({
          type: 'success',
          text: `Switched account to ${plan.name}.`,
        });
        await loadAll();
        return;
      }

      if (order.checkoutUrl) {
        setStatusMessage({
          type: 'success',
          text: `Live Stripe checkout session created (${order.payment.providerOrderId}). Complete checkout to activate.`,
        });
        return;
      }

      setPendingCheckout({ order, plan });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not initiate checkout.',
      });
    } finally {
      setProcessingPlanId(null);
    }
  };

  const handleConfirmSandboxPayment = async (simulateFailure = false) => {
    if (!pendingCheckout || !currentUser) return;
    setVerifying(true);
    setStatusMessage(null);
    try {
      const sbx = pendingCheckout.order.sandboxVerification;
      const res = await verifyBillingPayment({
        orderId: pendingCheckout.order.payment.providerOrderId,
        paymentId: sbx?.testPaymentId || `pay_live_${Date.now()}`,
        signature: sbx?.expectedSignature || '',
        paymentMethod: selectedPaymentMethod,
        simulateFailure,
      });
      onUserUpdated({ ...currentUser, subscription: res.subscription });
      setPendingCheckout(null);
      setStatusMessage({
        type: 'success',
        text: `Payment verified via HMAC-SHA256 (${res.invoice.invoiceNumber}). ${pendingCheckout.plan.name} is now active with ${res.subscription.creditsRemaining} AI credits.`,
      });
      await loadAll();
    } catch (err) {
      setPendingCheckout(null);
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Payment verification failed.',
      });
      await loadAll();
    } finally {
      setVerifying(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!currentUser) return;
    setCanceling(true);
    setStatusMessage(null);
    try {
      const res = await cancelBillingSubscription();
      onUserUpdated({ ...currentUser, subscription: res.subscription });
      setStatusMessage({ type: 'success', text: res.message });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to cancel subscription.',
      });
    } finally {
      setCanceling(false);
    }
  };

  const activeSub = currentUser?.subscription;
  const creditPct = activeSub
    ? Math.min(
        100,
        Math.round((activeSub.creditsRemaining / Math.max(1, activeSub.creditsTotal)) * 100),
      )
    : 0;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="premium-card rounded-2xl overflow-hidden">
        <div className="h-[3.5px] w-full indian-accent-strip" />
        <div className="p-5 sm:p-6 hero-indian-surface flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold text-pink-800 bg-pink-50 border border-pink-200 px-2.5 py-1 rounded-md">
              <CreditCard className="w-3.5 h-3.5" />
              SaaS Subscriptions · Razorpay & Stripe Verified Checkout
            </div>
            <h1 className="mt-2 font-editorial text-2xl sm:text-3xl font-bold text-stone-900">
              Plans, AI Credits & Commercial Billing
            </h1>
            <p className="mt-1 text-sm text-stone-600 max-w-2xl">
              All plan pricing, credit allowances, and feature gates are dynamically configured in
              SQLite and enforced server-side. No automatic overage charges ever occur.
            </p>
          </div>

          {/* Billing Controls */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <div className="inline-flex p-1 rounded-xl bg-white border border-amber-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-pink-700 text-white'
                    : 'text-stone-700 hover:bg-amber-50'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  billingCycle === 'yearly'
                    ? 'bg-pink-700 text-white'
                    : 'text-stone-700 hover:bg-amber-50'
                }`}
              >
                Yearly (Save 20%)
              </button>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-white border border-amber-200 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  setCurrency('INR');
                  setPreferredProvider('razorpay');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  currency === 'INR'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-700 hover:bg-amber-50'
                }`}
              >
                INR (₹)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCurrency('USD');
                  setPreferredProvider('stripe');
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                  currency === 'USD'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-700 hover:bg-amber-50'
                }`}
              >
                USD ($)
              </button>
            </div>
          </div>
        </div>

        {/* Active Account Entitlements Strip */}
        {activeSub && (
          <div className="border-t border-amber-200/70 bg-white px-5 py-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-center">
            <div>
              <div className="text-[11px] font-mono uppercase text-stone-500">Current Plan</div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-base font-bold text-stone-900">{activeSub.planName}</span>
                <span
                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded uppercase ${
                    activeSub.status === 'active'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-rose-100 text-rose-800'
                  }`}
                >
                  {activeSub.status}
                </span>
              </div>
              <div className="text-xs text-stone-500 mt-0.5">
                Renews {new Date(activeSub.currentPeriodEnd).toLocaleDateString()}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-700">AI Credits Balance</span>
                <span className="font-mono font-bold text-pink-700">
                  {activeSub.creditsRemaining} / {activeSub.creditsTotal}
                </span>
              </div>
              <div className="mt-1.5 w-full h-2 bg-stone-200 rounded-full overflow-hidden">
                <div
                  className="h-full indian-accent-strip transition-all duration-500"
                  style={{ width: `${creditPct}%` }}
                />
              </div>
              <div className="text-[11px] text-stone-500 mt-1">
                Quotas: {activeSub.maxProjects} projects · {activeSub.maxVibeApps} Vibe apps
              </div>
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase text-stone-500">Gateway Mode</div>
              <div className="mt-0.5 text-xs font-semibold text-stone-800">
                {gateways.razorpayLive || gateways.stripeLive
                  ? 'Live Merchant Keys Active'
                  : 'HMAC-SHA256 Verified Sandbox Mode'}
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                UPI · Cards · NetBanking · Invoices
              </div>
            </div>

            <div className="flex md:justify-end">
              {activeSub.planSlug !== 'free' && activeSub.status === 'active' ? (
                <button
                  type="button"
                  disabled={canceling}
                  onClick={handleCancelSubscription}
                  className="px-3.5 py-2 text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100 transition-colors"
                >
                  {canceling ? 'Canceling...' : 'Cancel Subscription'}
                </button>
              ) : (
                <span className="text-xs text-green-700 font-semibold inline-flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> Zero hidden charges
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {statusMessage && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-start justify-between gap-3 ${
            statusMessage.type === 'success'
              ? 'bg-green-50 border-green-200 text-green-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-start gap-2">
            {statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-green-700 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="text-stone-500 hover:text-stone-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Dynamic Configurable Plan Grid */}
      {loading ? (
        <div className="p-10 text-center text-sm text-stone-500 bg-white rounded-2xl border border-stone-200">
          Loading subscription plans from database...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {plans.map((plan) => {
            const isCurrent =
              activeSub?.planId === plan.id && activeSub?.status === 'active';
            const isHighlighted = plan.slug === 'pro';
            const price =
              currency === 'INR'
                ? billingCycle === 'yearly'
                  ? plan.priceYearlyInr
                  : plan.priceMonthlyInr
                : billingCycle === 'yearly'
                  ? plan.priceYearlyUsd
                  : plan.priceMonthlyUsd;

            return (
              <div
                key={plan.id}
                className={`rounded-2xl bg-white flex flex-col justify-between overflow-hidden transition-all ${
                  isHighlighted
                    ? 'border-2 border-pink-600 shadow-lg'
                    : 'border border-stone-200/90 hover:border-amber-300 shadow-xs'
                }`}
              >
                <div>
                  <div
                    className={`h-1.5 w-full ${
                      plan.slug === 'pro'
                        ? 'bg-pink-600'
                        : plan.slug === 'founder'
                          ? 'bg-green-600'
                          : plan.slug === 'starter'
                            ? 'bg-amber-500'
                            : 'bg-stone-300'
                    }`}
                  />
                  <div className="p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-lg font-bold text-stone-900">{plan.name}</h2>
                      {isHighlighted && (
                        <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-pink-100 text-pink-800">
                          Most Popular
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-stone-600 min-h-[32px]">{plan.tagline}</p>

                    <div className="mt-4 flex items-baseline gap-1">
                      <span className="text-3xl font-bold font-mono text-stone-950">
                        {currency === 'INR'
                          ? `₹${price.toLocaleString('en-IN')}`
                          : `$${price.toLocaleString('en-US')}`}
                      </span>
                      <span className="text-xs text-stone-500">
                        /{billingCycle === 'yearly' ? 'year' : 'month'}
                      </span>
                    </div>

                    <div className="mt-3 px-3 py-2 rounded-lg bg-amber-50/70 border border-amber-200/70 text-xs font-mono text-amber-950 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1 font-semibold">
                        <Zap className="w-3.5 h-3.5 text-amber-600" />
                        {plan.monthlyCredits.toLocaleString()} credits
                      </span>
                      <span className="text-[11px] text-stone-600">
                        {plan.maxProjects} proj · {plan.maxVibeApps} apps
                      </span>
                    </div>

                    <ul className="mt-4 space-y-2">
                      {plan.features.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2 text-xs text-stone-700">
                          <Check className="w-3.5 h-3.5 text-green-600 shrink-0 mt-0.5" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-5 pt-0">
                  <button
                    type="button"
                    disabled={isCurrent || processingPlanId === plan.id}
                    onClick={() => handleSelectPlan(plan)}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      isCurrent
                        ? 'bg-green-50 text-green-800 border border-green-200 cursor-default'
                        : isHighlighted
                          ? 'btn-primary-gradient text-white'
                          : 'bg-stone-900 text-white hover:bg-stone-800'
                    } disabled:opacity-70`}
                  >
                    {processingPlanId === plan.id ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Creating Order...
                      </>
                    ) : isCurrent ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Active Plan
                      </>
                    ) : (
                      <>
                        {plan.slug === 'free' ? 'Switch to Free' : `Subscribe to ${plan.name}`}
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Usage Analytics & Transaction / Invoice Ledger */}
      {currentUser && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Usage Summary */}
          <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-600" />
              Real-Time Usage Metering
            </h3>
            <p className="text-xs text-stone-500 mt-0.5">
              Every AI prompt, agent execution, Vibe build, test run, and deployment is recorded.
            </p>
            {usage && (
              <div className="mt-4 grid grid-cols-2 gap-3">
                {[
                  { label: 'Agent Runs', val: usage.totalAgentRuns },
                  { label: 'Vibe Studio Builds', val: usage.totalVibeBuilds },
                  { label: 'QA Test Runs', val: usage.totalTestRuns },
                  { label: 'Deployments', val: usage.totalDeployments },
                  { label: 'Credits Consumed', val: usage.totalCreditsConsumed },
                  { label: 'Est. AI Tokens', val: usage.totalTokensUsed.toLocaleString() },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="p-3 rounded-xl bg-stone-50 border border-stone-200/70"
                  >
                    <div className="text-[11px] text-stone-500">{m.label}</div>
                    <div className="mt-0.5 text-lg font-bold font-mono text-stone-900">
                      {m.val}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Invoices & Payment Transactions */}
          <div className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-pink-700" />
                  Verified Payment Transactions & Invoices
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Cryptographically verified server-side billing history.
                </p>
              </div>
              <span className="text-xs font-mono text-stone-500">
                {invoices.length} invoice(s)
              </span>
            </div>

            {transactions.length === 0 ? (
              <div className="mt-6 py-8 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-dashed border-stone-200">
                No payment transactions recorded yet. Select a plan above to start a verified checkout.
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-[11px] font-mono text-stone-500 uppercase">
                      <th className="py-2 pr-3">Plan</th>
                      <th className="py-2 pr-3">Amount</th>
                      <th className="py-2 pr-3">Gateway</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2">Invoice</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {transactions.slice(0, 10).map((tx) => {
                      const inv = invoices.find((i) => i.paymentId === tx.id);
                      return (
                        <tr key={tx.id}>
                          <td className="py-2.5 pr-3 font-semibold text-stone-900">
                            {tx.planName}
                            <div className="text-[10px] font-mono text-stone-400">
                              {tx.billingCycle} · {new Date(tx.createdAt).toLocaleDateString()}
                            </div>
                          </td>
                          <td className="py-2.5 pr-3 font-mono font-bold text-stone-900">
                            {tx.currency === 'INR'
                              ? `₹${tx.amountInr.toLocaleString('en-IN')}`
                              : `$${tx.amountUsd.toLocaleString('en-US')}`}
                          </td>
                          <td className="py-2.5 pr-3 capitalize text-stone-600">
                            {tx.provider} ({tx.paymentMethod})
                          </td>
                          <td className="py-2.5 pr-3">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono text-[10.5px] font-semibold uppercase ${
                                tx.status === 'verified'
                                  ? 'bg-green-100 text-green-800'
                                  : tx.status === 'failed'
                                    ? 'bg-rose-100 text-rose-800'
                                    : tx.status === 'refunded'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-stone-100 text-stone-700'
                              }`}
                            >
                              {tx.status === 'verified' && <CheckCircle2 className="w-3 h-3" />}
                              {tx.status === 'failed' && <XCircle className="w-3 h-3" />}
                              {tx.status}
                            </span>
                          </td>
                          <td className="py-2.5 font-mono text-[11px] text-pink-800">
                            {inv ? (
                              <span className="inline-flex items-center gap-1">
                                <FileText className="w-3 h-3" />
                                {inv.invoiceNumber}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cryptographically Verified Checkout Modal (Razorpay / Stripe / Sandbox) */}
      {pendingCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-950/55 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl border border-amber-300 shadow-2xl overflow-hidden">
            <div className="h-[3.5px] w-full indian-accent-strip" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono font-bold uppercase text-pink-700">
                    {pendingCheckout.order.gatewayMode === 'live'
                      ? 'Live Payment Checkout'
                      : 'HMAC-SHA256 Verified Sandbox Checkout'}
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-stone-900">
                    {pendingCheckout.plan.name} ({billingCycle})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPendingCheckout(null)}
                  className="p-1 text-stone-400 hover:text-stone-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="mt-4 p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center justify-between">
                <div>
                  <div className="text-xs text-stone-600">Order Reference</div>
                  <div className="text-xs font-mono font-semibold text-stone-900">
                    {pendingCheckout.order.payment.providerOrderId}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-stone-600">Total Payable</div>
                  <div className="text-xl font-bold font-mono text-stone-950">
                    {currency === 'INR'
                      ? `₹${pendingCheckout.order.payment.amountInr.toLocaleString('en-IN')}`
                      : `$${pendingCheckout.order.payment.amountUsd.toLocaleString('en-US')}`}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Select Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'upi', label: 'UPI / QR' },
                    { id: 'card', label: 'Card' },
                    { id: 'netbanking', label: 'NetBanking' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedPaymentMethod(m.id)}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border transition-colors ${
                        selectedPaymentMethod === m.id
                          ? 'bg-pink-50 border-pink-500 text-pink-900'
                          : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {pendingCheckout.order.sandboxVerification && (
                <div className="mt-4 p-3 rounded-xl bg-stone-50 border border-stone-200 text-[11px] text-stone-600 leading-relaxed">
                  <strong className="text-stone-800">Sandbox Test Mode:</strong>{' '}
                  {pendingCheckout.order.sandboxVerification.note}
                </div>
              )}

              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => handleConfirmSandboxPayment(false)}
                  className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold text-white btn-primary-gradient inline-flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {verifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <IndianRupee className="w-4 h-4" />
                  )}
                  Verify & Activate Subscription
                </button>

                <button
                  type="button"
                  disabled={verifying}
                  onClick={() => handleConfirmSandboxPayment(true)}
                  className="w-full py-2 px-4 rounded-xl text-xs font-semibold text-rose-800 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors"
                >
                  Simulate Bank Decline (Test Failure Handling)
                </button>
              </div>

              <div className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
                <Lock className="w-3.5 h-3.5 text-green-600" />
                Zero raw card storage · Backend HMAC-SHA256 verified
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
