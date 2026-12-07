import { Transaction } from '@/lib/types/finance';

export type SpendArchetype =
  | 'Disciplined Optimizer'
  | 'Weekend Experiential'
  | 'Convenience & Delivery Heavy'
  | 'Micro-Spend Impulse'
  | 'Steady Minimalist';

export interface SpendDnaProfile {
  archetype: SpendArchetype;
  archetypeSummary: string;
  weekendAvgDailySpend: number;
  weekdayAvgDailySpend: number;
  weekendMultiplier: number;
  microSpendCount: number;
  microSpendTotal: number;
  microSpendSharePct: number;
  tenYearSipOpportunityCost: number;
  convenienceDeliverySpend: number;
  convenienceSharePct: number;
  topMerchant: { name: string; amount: number; sharePct: number } | null;
  topActionableCut: string;
}

const CONVENIENCE_KEYWORDS = [
  'swiggy',
  'zomato',
  'blinkit',
  'zepto',
  'instamart',
  'uber',
  'ola',
  'rapido',
  'dunzo',
  'starbucks',
];

function computeMonthlySipFutureValue(
  monthlyAmount: number,
  annualRatePct: number,
  years: number
): number {
  if (monthlyAmount <= 0 || years <= 0) return 0;
  const r = annualRatePct / (12 * 100);
  const n = years * 12;
  const fv = monthlyAmount * (((Math.pow(1 + r, n) - 1) / r) * (1 + r));
  return Math.round(fv);
}

/**
 * Computes Behavioral Spend DNA from user expense transactions:
 * - Weekday vs. Weekend daily burn ratio
 * - Micro-spend impulse frequency (< ₹500)
 * - Convenience/delivery concentration
 * - 10-year compounded SIP opportunity cost (at 12% p.a.)
 */
export function analyzeBehavioralSpendDna(transactions: Transaction[]): SpendDnaProfile {
  const expenses = transactions.filter((t) => t.type === 'expense' && t.amount > 0);
  if (expenses.length === 0) {
    return {
      archetype: 'Steady Minimalist',
      archetypeSummary: 'Add expense transactions to unlock your behavioral spend fingerprint.',
      weekendAvgDailySpend: 0,
      weekdayAvgDailySpend: 0,
      weekendMultiplier: 1,
      microSpendCount: 0,
      microSpendTotal: 0,
      microSpendSharePct: 0,
      tenYearSipOpportunityCost: 0,
      convenienceDeliverySpend: 0,
      convenienceSharePct: 0,
      topMerchant: null,
      topActionableCut: 'Start logging daily expenses or scan bills to detect behavioral patterns.',
    };
  }

  let weekendTotal = 0;
  let weekdayTotal = 0;
  const weekendDates = new Set<string>();
  const weekdayDates = new Set<string>();

  let microSpendCount = 0;
  let microSpendTotal = 0;
  let convenienceDeliverySpend = 0;
  let totalExpense = 0;

  const merchantTotals: Record<string, number> = {};
  const activeMonths = new Set<string>();

  for (const tx of expenses) {
    totalExpense += tx.amount;
    if (tx.date && tx.date.length >= 7) {
      activeMonths.add(tx.date.substring(0, 7));
    }

    const d = new Date(`${tx.date}T12:00:00Z`);
    const day = d.getUTCDay(); // 0 = Sun, 6 = Sat
    const isWeekend = day === 0 || day === 6;

    // Exclude fixed rent/EMI from weekday/weekend discretionary burn comparison
    const isFixedObligation =
      tx.category === 'Housing & Rent' || tx.category === 'Debt & EMI';

    if (!isFixedObligation) {
      if (isWeekend) {
        weekendTotal += tx.amount;
        weekendDates.add(tx.date);
      } else {
        weekdayTotal += tx.amount;
        weekdayDates.add(tx.date);
      }
    }

    if (tx.amount < 500) {
      microSpendCount++;
      microSpendTotal += tx.amount;
    }

    const merchantLower = tx.merchant.toLowerCase();
    if (CONVENIENCE_KEYWORDS.some((kw) => merchantLower.includes(kw))) {
      convenienceDeliverySpend += tx.amount;
    }

    merchantTotals[tx.merchant] = (merchantTotals[tx.merchant] || 0) + tx.amount;
  }

  const weekendAvgDailySpend =
    weekendDates.size > 0 ? Math.round(weekendTotal / weekendDates.size) : 0;
  const weekdayAvgDailySpend =
    weekdayDates.size > 0 ? Math.round(weekdayTotal / weekdayDates.size) : 0;

  const weekendMultiplier =
    weekdayAvgDailySpend > 0
      ? parseFloat((weekendAvgDailySpend / weekdayAvgDailySpend).toFixed(2))
      : weekendAvgDailySpend > 0
      ? 2.0
      : 1.0;

  const microSpendSharePct = parseFloat(
    ((microSpendCount / expenses.length) * 100).toFixed(1)
  );
  const convenienceSharePct =
    totalExpense > 0
      ? parseFloat(((convenienceDeliverySpend / totalExpense) * 100).toFixed(1))
      : 0;

  const monthCount = Math.max(1, activeMonths.size);
  const monthlyMicroAndConvenienceLeak = Math.round(
    (microSpendTotal + convenienceDeliverySpend * 0.5) / monthCount
  );
  const tenYearSipOpportunityCost = computeMonthlySipFutureValue(
    monthlyMicroAndConvenienceLeak,
    12,
    10
  );

  const sortedMerchants = Object.entries(merchantTotals).sort((a, b) => b[1] - a[1]);
  const topMerchant =
    sortedMerchants.length > 0
      ? {
          name: sortedMerchants[0][0],
          amount: Math.round(sortedMerchants[0][1]),
          sharePct:
            totalExpense > 0
              ? parseFloat(((sortedMerchants[0][1] / totalExpense) * 100).toFixed(1))
              : 0,
        }
      : null;

  let archetype: SpendArchetype = 'Disciplined Optimizer';
  let archetypeSummary =
    'Your discretionary spending stays well-balanced across weekdays, weekends, and ticket sizes.';
  let topActionableCut =
    'Redirecting even ₹2,500/mo from discretionary leaks into a 12% index SIP builds ~₹5.8L in 10 years.';

  if (convenienceSharePct >= 18) {
    archetype = 'Convenience & Delivery Heavy';
    archetypeSummary = `${convenienceSharePct}% of your spend goes to delivery, dining, or on-demand rides.`;
    topActionableCut = `Halving your convenience spend frees ₹${Math.round(
      convenienceDeliverySpend / (2 * monthCount)
    ).toLocaleString('en-IN')}/mo — worth ₹${computeMonthlySipFutureValue(
      Math.round(convenienceDeliverySpend / (2 * monthCount)),
      12,
      10
    ).toLocaleString('en-IN')} over 10 years at 12% p.a.`;
  } else if (weekendMultiplier >= 1.5 && weekendTotal > 0) {
    archetype = 'Weekend Experiential';
    archetypeSummary = `Your daily discretionary spend jumps ${weekendMultiplier}x on Saturdays & Sundays vs. weekdays.`;
    topActionableCut = `Setting a weekend cap of ₹${Math.round(
      weekdayAvgDailySpend * 1.25
    ).toLocaleString('en-IN')}/day smooths monthly cash burn without hurting weekday routine.`;
  } else if (microSpendSharePct >= 45) {
    archetype = 'Micro-Spend Impulse';
    archetypeSummary = `${microSpendSharePct}% of your transactions are small <₹500 impulse/UPI tickets totaling ₹${microSpendTotal.toLocaleString('en-IN')}.`;
    topActionableCut = `Batching small <₹500 purchases into a weekly wallet cap could save ₹${Math.round(
      microSpendTotal / (2 * monthCount)
    ).toLocaleString('en-IN')}/mo.`;
  }

  return {
    archetype,
    archetypeSummary,
    weekendAvgDailySpend,
    weekdayAvgDailySpend,
    weekendMultiplier,
    microSpendCount,
    microSpendTotal: Math.round(microSpendTotal),
    microSpendSharePct,
    tenYearSipOpportunityCost,
    convenienceDeliverySpend: Math.round(convenienceDeliverySpend),
    convenienceSharePct,
    topMerchant,
    topActionableCut,
  };
}

