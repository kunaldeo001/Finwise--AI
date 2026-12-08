import { Transaction } from '@/lib/types/finance';

export type DashboardPeriod = 'current-month' | 'last-30' | 'last-90' | 'ytd';

export interface PeriodSummary {
  period: DashboardPeriod;
  label: string;
  inflow: number;
  outflow: number;
  netSavings: number;
  savingsRate: number;
  transactionCount: number;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getPeriodLabel(
  period: DashboardPeriod,
  referenceDate: Date = new Date()
): string {
  switch (period) {
    case 'current-month': {
      const monthName = referenceDate.toLocaleString('en-US', { month: 'short' });
      return `This Month (${monthName})`;
    }
    case 'last-30':
      return 'Last 30 Days';
    case 'last-90':
      return 'Last 90 Days';
    case 'ytd':
      return `Year to Date (${referenceDate.getFullYear()})`;
  }
}

export function filterTransactionsByPeriod(
  transactions: Transaction[],
  period: DashboardPeriod,
  referenceDate: Date = new Date()
): Transaction[] {
  const year = referenceDate.getFullYear();
  const monthPrefix = `${year}-${String(referenceDate.getMonth() + 1).padStart(2, '0')}`;
  const todayStr = toIsoDate(referenceDate);

  if (period === 'current-month') {
    const matches = transactions.filter((t) => t.date.startsWith(monthPrefix));
    // If demo/older dataset doesn't have entries in the exact calendar month, fall back to latest active month
    if (matches.length === 0 && transactions.length > 0) {
      const latestMonth = transactions
        .map((t) => t.date.substring(0, 7))
        .sort()
        .reverse()[0];
      return transactions.filter((t) => t.date.startsWith(latestMonth));
    }
    return matches;
  }

  if (period === 'ytd') {
    const startOfYear = `${year}-01-01`;
    const matches = transactions.filter((t) => t.date >= startOfYear && t.date <= todayStr);
    if (matches.length === 0 && transactions.length > 0) {
      const latestYear = transactions
        .map((t) => t.date.substring(0, 4))
        .sort()
        .reverse()[0];
      return transactions.filter((t) => t.date.startsWith(latestYear));
    }
    return matches;
  }

  const days = period === 'last-30' ? 30 : 90;
  // Anchor relative window to latest transaction if user is viewing historical demo data with no recent dates
  const hasRecent = transactions.some((t) => {
    const cutoff = new Date(referenceDate);
    cutoff.setDate(cutoff.getDate() - days);
    return t.date >= toIsoDate(cutoff);
  });

  const anchorDate =
    hasRecent || transactions.length === 0
      ? referenceDate
      : new Date(
          `${transactions.map((t) => t.date).sort().reverse()[0]}T12:00:00Z`
        );

  const cutoffDate = new Date(anchorDate);
  cutoffDate.setDate(cutoffDate.getDate() - days);
  const cutoffStr = toIsoDate(cutoffDate);
  const anchorStr = toIsoDate(anchorDate);

  return transactions.filter((t) => t.date >= cutoffStr && t.date <= anchorStr);
}

export function computePeriodMetrics(
  transactions: Transaction[],
  period: DashboardPeriod,
  referenceDate: Date = new Date()
): PeriodSummary {
  const scoped = filterTransactionsByPeriod(transactions, period, referenceDate);

  const inflow = scoped
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const outflow = scoped
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const netSavings = Math.max(0, inflow - outflow);
  const savingsRate = inflow > 0 ? (netSavings / inflow) * 100 : 0;

  return {
    period,
    label: getPeriodLabel(period, referenceDate),
    inflow,
    outflow,
    netSavings,
    savingsRate,
    transactionCount: scoped.length,
  };
}

