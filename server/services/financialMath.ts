import type { FeasibilityAnalysisOutput } from '../../shared/types.ts';

function toNonNegativeInt(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return Math.round(num);
}

/**
 * Deterministically reconciles LLM-generated financial feasibility numbers so
 * cost breakdowns, monthly net cashflows, and operating break-even customer counts
 * remain mathematically consistent and non-negative.
 */
export function reconcileFeasibilityFinancials(
  report: Omit<FeasibilityAnalysisOutput, 'generatedAt'>,
): Omit<FeasibilityAnalysisOutput, 'generatedAt'> {
  const fin = report.financial;
  if (!fin) return report;

  const costBreakdown = Array.isArray(fin.costBreakdown)
    ? fin.costBreakdown.map((item) => ({
        ...item,
        monthlyEstimateUsd: toNonNegativeInt(item.monthlyEstimateUsd, 0),
        basis: item.basis === 'verified_benchmark' ? ('verified_benchmark' as const) : ('ai_estimate' as const),
      }))
    : [];

  const breakdownSum = costBreakdown.reduce((acc, item) => acc + item.monthlyEstimateUsd, 0);
  const monthlyOpExUsd =
    breakdownSum > 0 ? breakdownSum : toNonNegativeInt(fin.monthlyOpExUsd, 0);
  const estimatedMvpCostUsd = toNonNegativeInt(fin.estimatedMvpCostUsd, 0);

  const pricingStrategies = Array.isArray(fin.pricingStrategies)
    ? fin.pricingStrategies.map((tier) => ({
        ...tier,
        monthlyPriceUsd: toNonNegativeInt(tier.monthlyPriceUsd, 0),
      }))
    : [];

  const monthlyProjections = Array.isArray(fin.monthlyProjections)
    ? fin.monthlyProjections.map((row, idx) => {
        const revenueUsd = toNonNegativeInt(row.revenueUsd, 0);
        const expensesUsd = toNonNegativeInt(row.expensesUsd, monthlyOpExUsd);
        const customers = toNonNegativeInt(row.customers, 0);
        return {
          month: row.month || `M${idx + 1}`,
          revenueUsd,
          expensesUsd,
          // Strictly enforce netCashflowUsd = revenueUsd - expensesUsd
          netCashflowUsd: revenueUsd - expensesUsd,
          customers,
        };
      })
    : [];

  const rawBreakEven = fin.breakEvenAssumptions || {
    estimatedBreakEvenMonth: 12,
    targetPayingCustomers: 10,
    estimatedArpuUsd: 100,
    estimatedCacUsd: 250,
    assumptionsNote: 'AI-modeled unit economics assumptions; not a financial guarantee.',
  };

  const estimatedArpuUsd = Math.max(1, toNonNegativeInt(rawBreakEven.estimatedArpuUsd, 100));
  const estimatedCacUsd = toNonNegativeInt(rawBreakEven.estimatedCacUsd, 0);

  // Operating break-even customer count = ceil(monthlyOpExUsd / estimatedArpuUsd)
  const reconciledCustomers =
    monthlyOpExUsd > 0
      ? Math.max(1, Math.ceil(monthlyOpExUsd / estimatedArpuUsd))
      : Math.max(1, toNonNegativeInt(rawBreakEven.targetPayingCustomers, 1));

  // Find first month with non-negative operating cashflow in the 12-month forecast
  const firstPositiveIdx = monthlyProjections.findIndex((m) => m.netCashflowUsd >= 0);
  const rawBeMonth = toNonNegativeInt(rawBreakEven.estimatedBreakEvenMonth, 0);
  const estimatedBreakEvenMonth =
    firstPositiveIdx !== -1
      ? firstPositiveIdx + 1
      : rawBeMonth > 0
        ? rawBeMonth
        : Math.max(13, monthlyProjections.length + 1);

  const methodologyDisclaimer =
    report.methodologyDisclaimer?.trim() ||
    'Market facts are sourced from live web retrieval where cited. All startup costs, OpEx, CAC, ARPU, and 12-month revenue projections are illustrative AI-modeled estimates rather than guaranteed financial outcomes.';

  return {
    ...report,
    methodologyDisclaimer,
    financial: {
      ...fin,
      estimatedMvpCostUsd,
      monthlyOpExUsd,
      costBreakdown,
      pricingStrategies,
      monthlyProjections,
      breakEvenAssumptions: {
        ...rawBreakEven,
        estimatedArpuUsd,
        estimatedCacUsd,
        targetPayingCustomers: reconciledCustomers,
        estimatedBreakEvenMonth,
        assumptionsNote:
          rawBreakEven.assumptionsNote?.trim() ||
          'Illustrative AI-modeled break-even assumptions reconciled against monthly OpEx and ARPU.',
      },
    },
  };
}
