import { DebtItem } from '@/lib/types/finance';

export type DebtPayoffStrategyType = 'baseline' | 'snowball' | 'avalanche';

export interface DebtPayoffOrderItem {
  id: string;
  name: string;
  interestRate: number;
  startingBalance: number;
  paidOffMonth: number;
  interestPaid: number;
}

export interface StrategySimulationResult {
  strategy: DebtPayoffStrategyType;
  label: string;
  totalMonths: number;
  totalInterestPaid: number;
  totalPrincipalPaid: number;
  monthsSavedVsBaseline: number;
  interestSavedVsBaseline: number;
  debtFreeDate: string; // YYYY-MM
  payoffOrder: DebtPayoffOrderItem[];
}

export interface DebtTimelinePoint {
  month: number;
  label: string;
  baselineBalance: number;
  snowballBalance: number;
  avalancheBalance: number;
}

export interface DebtStrategyComparison {
  totalInitialDebt: number;
  totalBaseEmi: number;
  extraMonthlyBudget: number;
  baseline: StrategySimulationResult;
  snowball: StrategySimulationResult;
  avalanche: StrategySimulationResult;
  recommendedStrategy: 'avalanche' | 'snowball' | 'equal';
  avalancheAdvantageInr: number;
  timeline: DebtTimelinePoint[];
}

interface SimLoanState {
  id: string;
  name: string;
  rate: number;
  monthlyRate: number;
  emi: number;
  startingBalance: number;
  balance: number;
  interestPaid: number;
  paidOffMonth: number | null;
}

function addMonthsYYYYMM(startDate: Date, months: number): string {
  const d = new Date(startDate.getFullYear(), startDate.getMonth() + months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function simulateSingleStrategy(
  debts: DebtItem[],
  strategy: DebtPayoffStrategyType,
  extraMonthlyBudget: number,
  referenceDate: Date
): { result: StrategySimulationResult; monthlyBalances: number[] } {
  const activeDebts = debts.filter((d) => d.remainingBalance > 0);
  if (activeDebts.length === 0) {
    return {
      result: {
        strategy,
        label:
          strategy === 'avalanche'
            ? 'Debt Avalanche (Highest APR First)'
            : strategy === 'snowball'
            ? 'Debt Snowball (Lowest Balance First)'
            : 'Baseline (Minimum EMIs Only)',
        totalMonths: 0,
        totalInterestPaid: 0,
        totalPrincipalPaid: 0,
        monthsSavedVsBaseline: 0,
        interestSavedVsBaseline: 0,
        debtFreeDate: addMonthsYYYYMM(referenceDate, 0),
        payoffOrder: [],
      },
      monthlyBalances: [0],
    };
  }

  const states: SimLoanState[] = activeDebts.map((d) => ({
    id: d.id,
    name: d.name,
    rate: d.interestRate,
    monthlyRate: d.interestRate > 0 ? d.interestRate / (12 * 100) : 0,
    emi: Math.max(d.emi || 0, Math.ceil((d.remainingBalance * (d.interestRate / 1200)) + 100)),
    startingBalance: d.remainingBalance,
    balance: d.remainingBalance,
    interestPaid: 0,
    paidOffMonth: null,
  }));

  const totalBaseEmiPool = states.reduce((s, l) => s + l.emi, 0);
  const effectiveExtra = strategy === 'baseline' ? 0 : Math.max(0, extraMonthlyBudget);
  const monthlyBalances: number[] = [
    Math.round(states.reduce((s, l) => s + l.balance, 0)),
  ];

  const maxMonths = 480; // 40 years cap
  let month = 0;

  while (states.some((l) => l.balance > 0.5) && month < maxMonths) {
    month++;

    // 1. Accrue monthly interest
    for (const loan of states) {
      if (loan.balance <= 0.5) continue;
      const interest = loan.balance * loan.monthlyRate;
      loan.interestPaid += interest;
      loan.balance += interest;
    }

    // 2. Determine available payment pool
    // For baseline: each active loan just pays its own EMI (no snowball rollover)
    // For snowball/avalanche: totalBaseEmiPool + effectiveExtra cascades to priority targets
    if (strategy === 'baseline') {
      for (const loan of states) {
        if (loan.balance <= 0.5) continue;
        const pay = Math.min(loan.balance, loan.emi);
        loan.balance -= pay;
        if (loan.balance <= 0.5) {
          loan.balance = 0;
          loan.paidOffMonth = month;
        }
      }
    } else {
      let remainingPool = totalBaseEmiPool + effectiveExtra;

      // First pay minimum EMI on every active loan
      for (const loan of states) {
        if (loan.balance <= 0.5) continue;
        const minPay = Math.min(loan.balance, loan.emi, remainingPool);
        loan.balance -= minPay;
        remainingPool -= minPay;
        if (loan.balance <= 0.5) {
          loan.balance = 0;
          loan.paidOffMonth = month;
        }
      }

      // Order remaining active loans by strategy priority
      const prioritized = states
        .filter((l) => l.balance > 0.5)
        .sort((a, b) => {
          if (strategy === 'avalanche') {
            return b.rate - a.rate || a.balance - b.balance;
          }
          // snowball: lowest remaining balance first
          return a.balance - b.balance || b.rate - a.rate;
        });

      // Cascade leftover pool (extra budget + freed EMIs from paid-off loans)
      for (const target of prioritized) {
        if (remainingPool <= 0.01) break;
        const extraPay = Math.min(target.balance, remainingPool);
        target.balance -= extraPay;
        remainingPool -= extraPay;
        if (target.balance <= 0.5) {
          target.balance = 0;
          target.paidOffMonth = month;
        }
      }
    }

    const totalRemaining = states.reduce((s, l) => s + l.balance, 0);
    monthlyBalances.push(Math.round(totalRemaining));
  }

  const totalInterestPaid = Math.round(
    states.reduce((s, l) => s + l.interestPaid, 0)
  );
  const totalPrincipalPaid = Math.round(
    states.reduce((s, l) => s + l.startingBalance, 0)
  );

  const payoffOrder: DebtPayoffOrderItem[] = [...states]
    .sort((a, b) => (a.paidOffMonth ?? maxMonths) - (b.paidOffMonth ?? maxMonths))
    .map((l) => ({
      id: l.id,
      name: l.name,
      interestRate: l.rate,
      startingBalance: Math.round(l.startingBalance),
      paidOffMonth: l.paidOffMonth ?? month,
      interestPaid: Math.round(l.interestPaid),
    }));

  return {
    result: {
      strategy,
      label:
        strategy === 'avalanche'
          ? 'Debt Avalanche (Highest APR First)'
          : strategy === 'snowball'
          ? 'Debt Snowball (Lowest Balance First)'
          : 'Baseline (Minimum EMIs Only)',
      totalMonths: month,
      totalInterestPaid,
      totalPrincipalPaid,
      monthsSavedVsBaseline: 0,
      interestSavedVsBaseline: 0,
      debtFreeDate: addMonthsYYYYMM(referenceDate, month),
      payoffOrder,
    },
    monthlyBalances,
  };
}

/**
 * Compares Baseline, Debt Snowball, and Debt Avalanche multi-loan payoff schedules
 * with automatic EMI rollover when individual loans are retired.
 */
export function calculateDebtPayoffStrategies(
  debts: DebtItem[],
  extraMonthlyBudget: number = 0,
  referenceDate: Date = new Date()
): DebtStrategyComparison {
  const baselineSim = simulateSingleStrategy(debts, 'baseline', 0, referenceDate);
  const snowballSim = simulateSingleStrategy(debts, 'snowball', extraMonthlyBudget, referenceDate);
  const avalancheSim = simulateSingleStrategy(debts, 'avalanche', extraMonthlyBudget, referenceDate);

  const baseMonths = baselineSim.result.totalMonths;
  const baseInterest = baselineSim.result.totalInterestPaid;

  snowballSim.result.monthsSavedVsBaseline = Math.max(0, baseMonths - snowballSim.result.totalMonths);
  snowballSim.result.interestSavedVsBaseline = Math.max(0, baseInterest - snowballSim.result.totalInterestPaid);

  avalancheSim.result.monthsSavedVsBaseline = Math.max(0, baseMonths - avalancheSim.result.totalMonths);
  avalancheSim.result.interestSavedVsBaseline = Math.max(0, baseInterest - avalancheSim.result.totalInterestPaid);

  const avalancheAdvantageInr =
    snowballSim.result.totalInterestPaid - avalancheSim.result.totalInterestPaid;

  const recommendedStrategy: 'avalanche' | 'snowball' | 'equal' =
    avalancheAdvantageInr > 500
      ? 'avalanche'
      : avalancheAdvantageInr < -500
      ? 'snowball'
      : 'equal';

  // Build evenly-spaced timeline points for charting (max ~24 points for clean Recharts rendering)
  const maxLen = Math.max(
    baselineSim.monthlyBalances.length,
    snowballSim.monthlyBalances.length,
    avalancheSim.monthlyBalances.length
  );
  const step = Math.max(1, Math.ceil((maxLen - 1) / 24));
  const timeline: DebtTimelinePoint[] = [];

  for (let m = 0; m < maxLen; m += step) {
    timeline.push({
      month: m,
      label: m === 0 ? 'Now' : m % 12 === 0 ? `Yr ${m / 12}` : `M${m}`,
      baselineBalance: baselineSim.monthlyBalances[m] ?? 0,
      snowballBalance: snowballSim.monthlyBalances[m] ?? 0,
      avalancheBalance: avalancheSim.monthlyBalances[m] ?? 0,
    });
  }
  const lastIdx = maxLen - 1;
  if (timeline.length > 0 && timeline[timeline.length - 1].month !== lastIdx) {
    timeline.push({
      month: lastIdx,
      label: `M${lastIdx}`,
      baselineBalance: baselineSim.monthlyBalances[lastIdx] ?? 0,
      snowballBalance: snowballSim.monthlyBalances[lastIdx] ?? 0,
      avalancheBalance: avalancheSim.monthlyBalances[lastIdx] ?? 0,
    });
  }

  return {
    totalInitialDebt: debts.reduce((s, d) => s + (d.remainingBalance || 0), 0),
    totalBaseEmi: debts.reduce((s, d) => s + (d.emi || 0), 0),
    extraMonthlyBudget,
    baseline: baselineSim.result,
    snowball: snowballSim.result,
    avalanche: avalancheSim.result,
    recommendedStrategy,
    avalancheAdvantageInr,
    timeline,
  };
}

