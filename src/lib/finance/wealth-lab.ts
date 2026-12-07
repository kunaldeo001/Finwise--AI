export interface MonteCarloFireInput {
  currentCorpus: number;
  monthlyInvestment: number;
  annualExpensesToday: number;
  yearsToHorizon: number;
  expectedAnnualReturnPct: number;
  annualVolatilityPct: number;
  annualInflationPct: number;
  safeWithdrawalRatePct: number;
  trials?: number;
  seed?: number;
}

export interface MonteCarloYearPoint {
  year: number;
  label: string;
  p10: number;
  p50: number;
  p90: number;
  targetLine: number;
}

export interface MonteCarloFireResult {
  todayFireNumber: number;
  leanFireNumber: number;
  fatFireNumber: number;
  inflationAdjustedFireNumber: number;
  coastFireNumber: number;
  isCoastFireReached: boolean;
  successProbabilityPct: number;
  medianEndingCorpus: number;
  p10EndingCorpus: number;
  p90EndingCorpus: number;
  trials: number;
  yearlyProjections: MonteCarloYearPoint[];
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleStandardNormal(rand: () => number): number {
  const u1 = Math.max(1e-7, rand());
  const u2 = rand();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((p / 100) * (sorted.length - 1)))
  );
  return Math.round(sorted[idx]);
}

/**
 * Runs a stochastic Monte Carlo simulation across N market return paths
 * using geometric Brownian motion style annual return sampling.
 */
export function runMonteCarloFireSimulation(
  input: MonteCarloFireInput
): MonteCarloFireResult {
  const trials = Math.min(2000, Math.max(100, input.trials ?? 600));
  const years = Math.min(45, Math.max(1, Math.round(input.yearsToHorizon)));
  const swr = Math.max(2, input.safeWithdrawalRatePct) / 100;
  const inflation = Math.max(0, input.annualInflationPct) / 100;
  const mu = input.expectedAnnualReturnPct / 100;
  const sigma = Math.max(0, input.annualVolatilityPct) / 100;

  const todayFireNumber = Math.round(Math.max(0, input.annualExpensesToday) / swr);
  const leanFireNumber = Math.round(todayFireNumber * 0.75);
  const fatFireNumber = Math.round(todayFireNumber * 1.6);
  const inflationAdjustedFireNumber = Math.round(
    todayFireNumber * Math.pow(1 + inflation, years)
  );

  const realReturn = (1 + mu) / (1 + inflation) - 1;
  const coastFireNumber =
    realReturn > 0
      ? Math.round(todayFireNumber / Math.pow(1 + realReturn, years))
      : todayFireNumber;
  const isCoastFireReached = input.currentCorpus >= coastFireNumber && todayFireNumber > 0;

  const rand = createMulberry32(input.seed ?? 202609);
  const annualContribution = Math.max(0, input.monthlyInvestment) * 12;

  // Store matrix [year][trial]
  const yearBuckets: number[][] = Array.from({ length: years + 1 }, () => []);

  for (let t = 0; t < trials; t++) {
    let corpus = Math.max(0, input.currentCorpus);
    yearBuckets[0].push(corpus);

    for (let y = 1; y <= years; y++) {
      const z = sampleStandardNormal(rand);
      // Log-normal return step to avoid impossible < -100% single-year crashes
      const annualReturn = Math.exp((mu - 0.5 * sigma * sigma) + sigma * z) - 1;
      corpus = Math.max(0, corpus * (1 + annualReturn) + annualContribution);
      yearBuckets[y].push(corpus);
    }
  }

  const yearlyProjections: MonteCarloYearPoint[] = yearBuckets.map((vals, y) => {
    const sorted = [...vals].sort((a, b) => a - b);
    return {
      year: y,
      label: y === 0 ? 'Now' : `Yr ${y}`,
      p10: percentile(sorted, 10),
      p50: percentile(sorted, 50),
      p90: percentile(sorted, 90),
      targetLine: Math.round(todayFireNumber * Math.pow(1 + inflation, y)),
    };
  });

  const finalSorted = [...yearBuckets[years]].sort((a, b) => a - b);
  const successCount = finalSorted.filter((v) => v >= inflationAdjustedFireNumber).length;
  const successProbabilityPct = Math.round((successCount / trials) * 100);

  return {
    todayFireNumber,
    leanFireNumber,
    fatFireNumber,
    inflationAdjustedFireNumber,
    coastFireNumber,
    isCoastFireReached,
    successProbabilityPct,
    medianEndingCorpus: percentile(finalSorted, 50),
    p10EndingCorpus: percentile(finalSorted, 10),
    p90EndingCorpus: percentile(finalSorted, 90),
    trials,
    yearlyProjections,
  };
}

// ============================================================================
// Indian Income Tax Regime Optimizer (FY 2025-26 / AY 2026-27)
// ============================================================================

export interface TaxOptimizerInput {
  annualGrossIncome: number;
  isSalaried: boolean;
  deduction80C: number; // max 150,000
  deduction80D: number; // max 50,000
  nps80CCD1B: number; // max 50,000
  hraExemption: number;
  homeLoanInterest24B: number; // max 200,000
}

export interface TaxBreakdown {
  regime: 'new' | 'old';
  grossIncome: number;
  standardDeduction: number;
  chapter6ADeductions: number;
  taxableIncome: number;
  slabTaxBeforeRebate: number;
  rebate87A: number;
  cess4Pct: number;
  totalTax: number;
  effectiveTaxRatePct: number;
  inHandAnnual: number;
  inHandMonthly: number;
}

export interface TaxComparisonResult {
  newRegime: TaxBreakdown;
  oldRegime: TaxBreakdown;
  recommendedRegime: 'new' | 'old' | 'equal';
  taxSavings: number;
  unused80CCapacity: number;
  unusedNpsCapacity: number;
  actionableTip: string;
}

function computeProgressiveSlabs(
  taxableIncome: number,
  slabs: Array<{ limit: number; rate: number }>
): number {
  let remaining = Math.max(0, taxableIncome);
  let prevLimit = 0;
  let tax = 0;

  for (const slab of slabs) {
    if (remaining <= 0) break;
    const width = slab.limit === Infinity ? remaining : Math.max(0, slab.limit - prevLimit);
    const taxableInSlab = Math.min(remaining, width);
    tax += taxableInSlab * slab.rate;
    remaining -= taxableInSlab;
    prevLimit = slab.limit;
  }
  return tax;
}

/**
 * Compares Old vs. New Indian Income Tax Regimes (FY 2025-26 slabs & rebates).
 */
export function compareIndianTaxRegimes(input: TaxOptimizerInput): TaxComparisonResult {
  const gross = Math.max(0, input.annualGrossIncome);

  // 1. NEW REGIME (FY 2025-26)
  const newStdDed = input.isSalaried ? Math.min(gross, 75_000) : 0;
  const newTaxable = Math.max(0, gross - newStdDed);
  const newSlabTax = computeProgressiveSlabs(newTaxable, [
    { limit: 400_000, rate: 0 },
    { limit: 800_000, rate: 0.05 },
    { limit: 1_200_000, rate: 0.1 },
    { limit: 1_600_000, rate: 0.15 },
    { limit: 2_000_000, rate: 0.2 },
    { limit: 2_400_000, rate: 0.25 },
    { limit: Infinity, rate: 0.3 },
  ]);

  // Section 87A rebate up to ₹12,00,000 taxable income (max ₹60,000) + marginal relief
  let newRebate = 0;
  let newTaxAfterRebate = newSlabTax;
  if (newTaxable <= 1_200_000) {
    newRebate = newSlabTax;
    newTaxAfterRebate = 0;
  } else {
    const excessOver12L = newTaxable - 1_200_000;
    if (newSlabTax > excessOver12L) {
      // Marginal relief caps tax increase to excess income above ₹12L
      newRebate = newSlabTax - excessOver12L;
      newTaxAfterRebate = excessOver12L;
    }
  }
  const newCess = Math.round(newTaxAfterRebate * 0.04);
  const newTotalTax = Math.round(newTaxAfterRebate + newCess);

  // 2. OLD REGIME
  const oldStdDed = input.isSalaried ? Math.min(gross, 50_000) : 0;
  const capped80C = Math.min(150_000, Math.max(0, input.deduction80C));
  const capped80D = Math.min(50_000, Math.max(0, input.deduction80D));
  const cappedNps = Math.min(50_000, Math.max(0, input.nps80CCD1B));
  const cappedHra = Math.max(0, input.hraExemption);
  const capped24B = Math.min(200_000, Math.max(0, input.homeLoanInterest24B));

  const oldChapter6A = capped80C + capped80D + cappedNps + cappedHra + capped24B;
  const oldTaxable = Math.max(0, gross - oldStdDed - oldChapter6A);

  const oldSlabTax = computeProgressiveSlabs(oldTaxable, [
    { limit: 250_000, rate: 0 },
    { limit: 500_000, rate: 0.05 },
    { limit: 1_000_000, rate: 0.2 },
    { limit: Infinity, rate: 0.3 },
  ]);

  const oldRebate = oldTaxable <= 500_000 ? oldSlabTax : 0;
  const oldTaxAfterRebate = Math.max(0, oldSlabTax - oldRebate);
  const oldCess = Math.round(oldTaxAfterRebate * 0.04);
  const oldTotalTax = Math.round(oldTaxAfterRebate + oldCess);

  const recommendedRegime: 'new' | 'old' | 'equal' =
    newTotalTax < oldTotalTax ? 'new' : oldTotalTax < newTotalTax ? 'old' : 'equal';
  const taxSavings = Math.abs(newTotalTax - oldTotalTax);

  const unused80CCapacity = Math.max(0, 150_000 - capped80C);
  const unusedNpsCapacity = Math.max(0, 50_000 - cappedNps);

  let actionableTip = '';
  if (recommendedRegime === 'new') {
    actionableTip =
      newTotalTax === 0
        ? 'You qualify for zero tax under New Regime Section 87A (taxable income ≤ ₹12L).'
        : `New Regime saves ₹${taxSavings.toLocaleString('en-IN')}/yr with zero lock-in requirements. Only switch to Old if deductions exceed ₹${(oldChapter6A + Math.round(taxSavings / 0.3)).toLocaleString('en-IN')}.`;
  } else if (recommendedRegime === 'old') {
    actionableTip =
      unused80CCapacity > 0 || unusedNpsCapacity > 0
        ? `Old Regime already saves ₹${taxSavings.toLocaleString('en-IN')}. You still have ₹${unused80CCapacity.toLocaleString('en-IN')} unused 80C and ₹${unusedNpsCapacity.toLocaleString('en-IN')} NPS capacity.`
        : `Old Regime maximizes your savings by ₹${taxSavings.toLocaleString('en-IN')}/yr with your current deductions.`;
  } else {
    actionableTip = 'Both regimes yield identical tax liability at your current deduction mix.';
  }

  return {
    newRegime: {
      regime: 'new',
      grossIncome: gross,
      standardDeduction: newStdDed,
      chapter6ADeductions: 0,
      taxableIncome: newTaxable,
      slabTaxBeforeRebate: Math.round(newSlabTax),
      rebate87A: Math.round(newRebate),
      cess4Pct: newCess,
      totalTax: newTotalTax,
      effectiveTaxRatePct: gross > 0 ? parseFloat(((newTotalTax / gross) * 100).toFixed(1)) : 0,
      inHandAnnual: Math.max(0, gross - newTotalTax),
      inHandMonthly: Math.round(Math.max(0, gross - newTotalTax) / 12),
    },
    oldRegime: {
      regime: 'old',
      grossIncome: gross,
      standardDeduction: oldStdDed,
      chapter6ADeductions: oldChapter6A,
      taxableIncome: oldTaxable,
      slabTaxBeforeRebate: Math.round(oldSlabTax),
      rebate87A: Math.round(oldRebate),
      cess4Pct: oldCess,
      totalTax: oldTotalTax,
      effectiveTaxRatePct: gross > 0 ? parseFloat(((oldTotalTax / gross) * 100).toFixed(1)) : 0,
      inHandAnnual: Math.max(0, gross - oldTotalTax),
      inHandMonthly: Math.round(Math.max(0, gross - oldTotalTax) / 12),
    },
    recommendedRegime,
    taxSavings,
    unused80CCapacity,
    unusedNpsCapacity,
    actionableTip,
  };
}

