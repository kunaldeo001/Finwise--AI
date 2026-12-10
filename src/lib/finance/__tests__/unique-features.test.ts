import { describe, it, expect } from 'vitest';
import { parseNaturalLanguageTransaction } from '@/lib/finance/nl-transaction-parser';
import { calculateDebtPayoffStrategies } from '@/lib/finance/debt-strategy';
import {
  runMonteCarloFireSimulation,
  compareIndianTaxRegimes,
} from '@/lib/finance/wealth-lab';
import { analyzeBehavioralSpendDna } from '@/lib/finance/spend-dna';
import { computePeriodMetrics } from '@/lib/finance/period-filter';
import { sanitizeFirestorePayload } from '@/lib/finance/firestore-service';
import { isFirestorePermissionError } from '@/lib/finance/local-fallback-store';
import { DebtItem, Transaction } from '@/lib/types/finance';

describe('Natural Language Transaction Parser', () => {
  const refDate = new Date('2026-09-25T10:00:00Z');

  it('parses expense with currency, merchant, UPI, and relative date', () => {
    const parsed = parseNaturalLanguageTransaction(
      'Paid ₹480 to Swiggy via UPI yesterday',
      refDate
    );
    expect(parsed.isValid).toBe(true);
    expect(parsed.type).toBe('expense');
    expect(parsed.amount).toBe(480);
    expect(parsed.merchant).toContain('Swiggy');
    expect(parsed.category).toBe('Food & Dining');
    expect(parsed.paymentMethod).toBe('UPI');
    expect(parsed.date).toBe('2026-09-24');
    expect(parsed.confidence).toBeGreaterThanOrEqual(85);
  });

  it('parses shorthand multipliers (k / L) and income intent', () => {
    const parsed = parseNaturalLanguageTransaction(
      'Salary credited 1.2L via net banking today',
      refDate
    );
    expect(parsed.isValid).toBe(true);
    expect(parsed.type).toBe('income');
    expect(parsed.amount).toBe(120000);
    expect(parsed.category).toBe('Salary');
    expect(parsed.paymentMethod).toBe('Net Banking');
    expect(parsed.date).toBe('2026-09-25');
  });

  it('detects recurring credit card subscriptions', () => {
    const parsed = parseNaturalLanguageTransaction(
      'Netflix 649 monthly credit card',
      refDate
    );
    expect(parsed.isValid).toBe(true);
    expect(parsed.amount).toBe(649);
    expect(parsed.category).toBe('Subscriptions');
    expect(parsed.paymentMethod).toBe('Credit Card');
    expect(parsed.isRecurring).toBe(true);
  });

  it('returns invalid for inputs without an amount', () => {
    const parsed = parseNaturalLanguageTransaction('Bought coffee at Starbucks', refDate);
    expect(parsed.isValid).toBe(false);
    expect(parsed.amount).toBeNull();
  });
});

describe('Multi-Debt Avalanche vs. Snowball Optimizer', () => {
  const sampleDebts: DebtItem[] = [
    {
      id: 'd1',
      userId: 'u1',
      name: 'Credit Card Revolver',
      principal: 100000,
      interestRate: 36,
      tenureMonths: 24,
      emi: 6000,
      remainingBalance: 80000,
      startDate: '2026-01-01',
      category: 'Credit Card',
    },
    {
      id: 'd2',
      userId: 'u1',
      name: 'Personal Loan',
      principal: 300000,
      interestRate: 13.5,
      tenureMonths: 36,
      emi: 10200,
      remainingBalance: 220000,
      startDate: '2025-06-01',
      category: 'Personal Loan',
    },
    {
      id: 'd3',
      userId: 'u1',
      name: 'Small Gadget EMI',
      principal: 45000,
      interestRate: 10,
      tenureMonths: 12,
      emi: 4000,
      remainingBalance: 25000,
      startDate: '2026-04-01',
      category: 'Other',
    },
  ];

  it('saves months and interest compared to baseline when extra surplus is applied', () => {
    const res = calculateDebtPayoffStrategies(sampleDebts, 8000, new Date('2026-09-01'));
    expect(res.avalanche.totalMonths).toBeLessThan(res.baseline.totalMonths);
    expect(res.avalanche.interestSavedVsBaseline).toBeGreaterThan(0);
    expect(res.snowball.interestSavedVsBaseline).toBeGreaterThan(0);
    // Avalanche pays highest APR (Credit Card 36%) before lower APR or equals/beats snowball on interest
    expect(res.avalanche.totalInterestPaid).toBeLessThanOrEqual(res.snowball.totalInterestPaid);
    expect(res.timeline.length).toBeGreaterThan(2);
  });

  it('orders Snowball by lowest starting balance first', () => {
    const res = calculateDebtPayoffStrategies(sampleDebts, 5000, new Date('2026-09-01'));
    expect(res.snowball.payoffOrder[0].name).toBe('Small Gadget EMI');
  });

  it('handles empty debt list gracefully', () => {
    const res = calculateDebtPayoffStrategies([], 5000);
    expect(res.totalInitialDebt).toBe(0);
    expect(res.avalanche.totalMonths).toBe(0);
  });
});

describe('Wealth Lab: Monte Carlo FIRE & Indian Tax Regime Optimizer', () => {
  it('runs deterministic-seeded Monte Carlo simulation with ordered percentiles', () => {
    const sim = runMonteCarloFireSimulation({
      currentCorpus: 500000,
      monthlyInvestment: 40000,
      annualExpensesToday: 600000,
      yearsToHorizon: 15,
      expectedAnnualReturnPct: 12,
      annualVolatilityPct: 14,
      annualInflationPct: 6,
      safeWithdrawalRatePct: 4,
      trials: 400,
      seed: 12345,
    });

    expect(sim.todayFireNumber).toBe(15000000);
    expect(sim.p10EndingCorpus).toBeLessThanOrEqual(sim.medianEndingCorpus);
    expect(sim.medianEndingCorpus).toBeLessThanOrEqual(sim.p90EndingCorpus);
    expect(sim.yearlyProjections).toHaveLength(16);
    expect(sim.successProbabilityPct).toBeGreaterThanOrEqual(0);
    expect(sim.successProbabilityPct).toBeLessThanOrEqual(100);
  });

  it('applies FY 2025-26 New Regime zero-tax 87A rebate up to ₹12.75L salaried gross', () => {
    const tax = compareIndianTaxRegimes({
      annualGrossIncome: 1250000,
      isSalaried: true,
      deduction80C: 150000,
      deduction80D: 25000,
      nps80CCD1B: 0,
      hraExemption: 0,
      homeLoanInterest24B: 0,
    });

    // 12,50,000 - 75,000 std ded = 11,75,000 <= 12,00,000 => 0 tax in New Regime
    expect(tax.newRegime.taxableIncome).toBe(1175000);
    expect(tax.newRegime.totalTax).toBe(0);
    expect(tax.recommendedRegime).toBe('new');
  });

  it('favors Old Regime when large deductions (80C + 80D + NPS + HRA + 24b) exceed breakeven', () => {
    const tax = compareIndianTaxRegimes({
      annualGrossIncome: 2200000,
      isSalaried: true,
      deduction80C: 150000,
      deduction80D: 50000,
      nps80CCD1B: 50000,
      hraExemption: 360000,
      homeLoanInterest24B: 200000,
    });

    expect(tax.oldRegime.totalTax).toBeLessThan(tax.newRegime.totalTax);
    expect(tax.recommendedRegime).toBe('old');
    expect(tax.taxSavings).toBeGreaterThan(0);
  });
});

describe('Behavioral Spend DNA Engine', () => {
  const sampleTxs: Transaction[] = [
    {
      id: '1',
      userId: 'u1',
      date: '2026-09-05', // Saturday
      amount: 450,
      type: 'expense',
      category: 'Food & Dining',
      merchant: 'Swiggy',
      createdAt: '2026-09-05T00:00:00Z',
    },
    {
      id: '2',
      userId: 'u1',
      date: '2026-09-06', // Sunday
      amount: 380,
      type: 'expense',
      category: 'Food & Dining',
      merchant: 'Zomato',
      createdAt: '2026-09-06T00:00:00Z',
    },
    {
      id: '3',
      userId: 'u1',
      date: '2026-09-08', // Tuesday
      amount: 250,
      type: 'expense',
      category: 'Transportation',
      merchant: 'Uber',
      createdAt: '2026-09-08T00:00:00Z',
    },
    {
      id: '4',
      userId: 'u1',
      date: '2026-09-09', // Wednesday
      amount: 2000,
      type: 'expense',
      category: 'Shopping',
      merchant: 'Amazon',
      createdAt: '2026-09-09T00:00:00Z',
    },
  ];

  it('calculates micro-spends, convenience share, and 10-year SIP opportunity cost', () => {
    const dna = analyzeBehavioralSpendDna(sampleTxs);
    expect(dna.microSpendCount).toBe(3);
    expect(dna.microSpendTotal).toBe(1080);
    expect(dna.convenienceDeliverySpend).toBe(1080);
    expect(dna.tenYearSipOpportunityCost).toBeGreaterThan(1080);
    expect(dna.topMerchant?.name).toBe('Amazon');
  });

  it('handles empty transactions cleanly', () => {
    const dna = analyzeBehavioralSpendDna([]);
    expect(dna.microSpendCount).toBe(0);
    expect(dna.topMerchant).toBeNull();
  });
});

describe('Dashboard Period Filter Engine', () => {
  const ref = new Date('2026-09-28T10:00:00Z');
  const txs: Transaction[] = [
    {
      id: 'p1',
      userId: 'u1',
      date: '2026-09-20',
      amount: 100000,
      type: 'income',
      category: 'Salary',
      merchant: 'Employer',
      createdAt: '2026-09-20T00:00:00Z',
    },
    {
      id: 'p2',
      userId: 'u1',
      date: '2026-09-18',
      amount: 20000,
      type: 'expense',
      category: 'Food & Dining',
      merchant: 'Groceries',
      createdAt: '2026-09-18T00:00:00Z',
    },
    {
      id: 'p3',
      userId: 'u1',
      date: '2026-07-15',
      amount: 15000,
      type: 'expense',
      category: 'Shopping',
      merchant: 'Flipkart',
      createdAt: '2026-07-15T00:00:00Z',
    },
  ];

  it('computes current-month inflow, outflow, savings rate, and transaction count', () => {
    const summary = computePeriodMetrics(txs, 'current-month', ref);
    expect(summary.inflow).toBe(100000);
    expect(summary.outflow).toBe(20000);
    expect(summary.netSavings).toBe(80000);
    expect(summary.savingsRate).toBe(80);
    expect(summary.transactionCount).toBe(2);
  });

  it('includes 90-day transactions when last-90 is selected', () => {
    const summary = computePeriodMetrics(txs, 'last-90', ref);
    expect(summary.outflow).toBe(35000);
    expect(summary.transactionCount).toBe(3);
  });
});

describe('Firestore Payload Sanitizer', () => {
  it('strips undefined fields from nested objects and arrays', () => {
    const raw = {
      merchant: '333',
      totalAmount: 999,
      tax: undefined,
      notes: undefined,
      items: [{ name: 'Milk', unitPrice: undefined, total: 60 }],
    };
    const cleaned = sanitizeFirestorePayload(raw);
    expect('tax' in cleaned).toBe(false);
    expect('notes' in cleaned).toBe(false);
    expect('unitPrice' in cleaned.items[0]).toBe(false);
    expect(cleaned.merchant).toBe('333');
    expect(cleaned.totalAmount).toBe(999);
  });

  it('detects Firebase permission-denied errors accurately', () => {
    expect(isFirestorePermissionError({ code: 'permission-denied', message: 'Denied' })).toBe(true);
    expect(isFirestorePermissionError(new Error('Missing or insufficient permissions.'))).toBe(true);
    expect(isFirestorePermissionError(new Error('Network timeout'))).toBe(false);
  });
});
