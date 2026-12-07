'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Slider } from '@/components/ui/slider';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import {
  Flame,
  Landmark,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { useFinwiseData } from '@/hooks/use-finwise-data';
import { Tilt3DCard } from '@/components/ui/tilt-3d-card';
import {
  runMonteCarloFireSimulation,
  compareIndianTaxRegimes,
} from '@/lib/finance/wealth-lab';
import { cn } from '@/lib/utils';

function formatInrCompact(val: number): string {
  if (val >= 10_000_000) return `₹${(val / 10_000_000).toFixed(2)} Cr`;
  if (val >= 100_000) return `₹${(val / 100_000).toFixed(1)} L`;
  return `₹${val.toLocaleString('en-IN')}`;
}

export function WealthLabDashboard() {
  const finwise = useFinwiseData();

  // Derive realistic defaults from user's live FinWise financial state
  const defaultCorpus = Math.max(
    100_000,
    Math.round((finwise.totals.currentPortfolioValue || 450_000) + (finwise.totals.totalBalance || 85_000))
  );
  const defaultMonthlySip = Math.max(
    15_000,
    Math.round(finwise.totals.netSavings > 5000 ? finwise.totals.netSavings * 0.6 : 35_000)
  );
  const defaultAnnualExpense = Math.max(
    360_000,
    Math.round((finwise.totals.currentMonthExpenses || 55_000) * 12)
  );
  const defaultAnnualIncome = Math.max(
    600_000,
    Math.round((finwise.totals.currentMonthIncome || 145_000) * 12)
  );
  const hasHomeLoan = finwise.debts.some((d) => d.category === 'Home Loan');

  // Monte Carlo FIRE states
  const [currentCorpus, setCurrentCorpus] = useState<number>(defaultCorpus);
  const [monthlyInvestment, setMonthlyInvestment] = useState<number>(defaultMonthlySip);
  const [annualExpenses, setAnnualExpenses] = useState<number>(defaultAnnualExpense);
  const [yearsToHorizon, setYearsToHorizon] = useState<number>(15);
  const [expectedReturn, setExpectedReturn] = useState<number>(11.5);
  const [volatility, setVolatility] = useState<number>(14);
  const [inflation, setInflation] = useState<number>(6);
  const [swr, setSwr] = useState<number>(4);

  const fireResult = useMemo(
    () =>
      runMonteCarloFireSimulation({
        currentCorpus,
        monthlyInvestment,
        annualExpensesToday: annualExpenses,
        yearsToHorizon,
        expectedAnnualReturnPct: expectedReturn,
        annualVolatilityPct: volatility,
        annualInflationPct: inflation,
        safeWithdrawalRatePct: swr,
        trials: 600,
      }),
    [
      currentCorpus,
      monthlyInvestment,
      annualExpenses,
      yearsToHorizon,
      expectedReturn,
      volatility,
      inflation,
      swr,
    ]
  );

  // Tax Optimizer states
  const [annualGross, setAnnualGross] = useState<number>(defaultAnnualIncome);
  const [isSalaried, setIsSalaried] = useState<boolean>(true);
  const [ded80C, setDed80C] = useState<number>(150_000);
  const [ded80D, setDed80D] = useState<number>(25_000);
  const [nps80CCD1B, setNps80CCD1B] = useState<number>(50_000);
  const [hraExemption, setHraExemption] = useState<number>(120_000);
  const [homeLoan24B, setHomeLoan24B] = useState<number>(hasHomeLoan ? 180_000 : 0);

  const taxComparison = useMemo(
    () =>
      compareIndianTaxRegimes({
        annualGrossIncome: annualGross,
        isSalaried,
        deduction80C: ded80C,
        deduction80D: ded80D,
        nps80CCD1B,
        hraExemption,
        homeLoanInterest24B: homeLoan24B,
      }),
    [annualGross, isSalaried, ded80C, ded80D, nps80CCD1B, hraExemption, homeLoan24B]
  );

  return (
    <Tabs defaultValue="fire" className="space-y-6">
      <TabsList className="grid w-full max-w-md grid-cols-2">
        <TabsTrigger value="fire" className="gap-1.5 text-xs">
          <Flame className="size-3.5" />
          Monte Carlo FIRE Lab
        </TabsTrigger>
        <TabsTrigger value="tax" className="gap-1.5 text-xs">
          <Landmark className="size-3.5" />
          FY 25–26 Tax Optimizer
        </TabsTrigger>
      </TabsList>

      {/* TAB 1: MONTE CARLO FIRE */}
      <TabsContent value="fire" className="space-y-6">
        {/* Top Milestone KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Tilt3DCard maxTiltDeg={7} glowColor="rgba(16, 185, 129, 0.18)" className="rounded-xl">
          <Card className="h-full border border-border/70">
            <CardHeader className="p-4 pb-1">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                FIRE Success Probability
              </span>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div
                className={cn(
                  'text-2xl font-bold tabular-nums',
                  fireResult.successProbabilityPct >= 75
                    ? 'text-emerald-400'
                    : fireResult.successProbabilityPct >= 50
                    ? 'text-amber-400'
                    : 'text-rose-400'
                )}
              >
                {fireResult.successProbabilityPct}%
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Across {fireResult.trials} stochastic market paths
              </p>
            </CardContent>
          </Card>
          </Tilt3DCard>

          <Tilt3DCard maxTiltDeg={7} glowColor="rgba(56, 189, 248, 0.18)" className="rounded-xl">
          <Card className="h-full border border-border/70">
            <CardHeader className="p-4 pb-1">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                Inflation-Adjusted FIRE Target
              </span>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tabular-nums text-foreground">
                {formatInrCompact(fireResult.inflationAdjustedFireNumber)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Today&apos;s equivalent: {formatInrCompact(fireResult.todayFireNumber)} ({swr}% SWR)
              </p>
            </CardContent>
          </Card>
          </Tilt3DCard>

          <Tilt3DCard maxTiltDeg={7} glowColor="rgba(56, 189, 248, 0.18)" className="rounded-xl">
          <Card className="h-full border border-border/70">
            <CardHeader className="p-4 pb-1">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                Median (P50) Projected Corpus
              </span>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tabular-nums text-sky-400">
                {formatInrCompact(fireResult.medianEndingCorpus)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">
                Range: {formatInrCompact(fireResult.p10EndingCorpus)} (P10) – {formatInrCompact(fireResult.p90EndingCorpus)} (P90)
              </p>
            </CardContent>
          </Card>
          </Tilt3DCard>

          <Tilt3DCard maxTiltDeg={7} glowColor="rgba(139, 92, 246, 0.18)" className="rounded-xl">
          <Card className="h-full border border-border/70">
            <CardHeader className="p-4 pb-1">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                Coast FIRE Milestone
              </span>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              <div className="text-2xl font-bold tabular-nums text-violet-400">
                {formatInrCompact(fireResult.coastFireNumber)}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 flex items-center gap-1">
                {fireResult.isCoastFireReached ? (
                  <>
                    <CheckCircle2 className="size-3 text-emerald-400" />
                    <span className="text-emerald-400 font-medium">Coast FIRE reached!</span>
                  </>
                ) : (
                  <span>
                    Lean: {formatInrCompact(fireResult.leanFireNumber)} · Fat: {formatInrCompact(fireResult.fatFireNumber)}
                  </span>
                )}
              </p>
            </CardContent>
          </Card>
          </Tilt3DCard>
        </div>

        {/* Sliders + Fan Chart */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card className="border border-border/70">
            <CardHeader className="p-4 pb-3 border-b">
              <CardTitle className="text-sm font-semibold">Simulation Parameters</CardTitle>
              <CardDescription className="text-xs">
                Stress-test sequence-of-returns risk with volatility & inflation
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Starting Investable Corpus</span>
                  <span className="font-semibold">{formatInrCompact(currentCorpus)}</span>
                </div>
                <Slider
                  value={[currentCorpus]}
                  min={0}
                  max={10_000_000}
                  step={50_000}
                  onValueChange={(v) => setCurrentCorpus(v[0])}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Monthly SIP / Investment</span>
                  <span className="font-semibold text-emerald-400">
                    ₹{monthlyInvestment.toLocaleString('en-IN')}/mo
                  </span>
                </div>
                <Slider
                  value={[monthlyInvestment]}
                  min={0}
                  max={250_000}
                  step={2500}
                  onValueChange={(v) => setMonthlyInvestment(v[0])}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Annual Living Expenses (Today)</span>
                  <span className="font-semibold">{formatInrCompact(annualExpenses)}/yr</span>
                </div>
                <Slider
                  value={[annualExpenses]}
                  min={180_000}
                  max={3_600_000}
                  step={30_000}
                  onValueChange={(v) => setAnnualExpenses(v[0])}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Horizon (Years to Retirement)</span>
                  <span className="font-semibold">{yearsToHorizon} years</span>
                </div>
                <Slider
                  value={[yearsToHorizon]}
                  min={3}
                  max={35}
                  step={1}
                  onValueChange={(v) => setYearsToHorizon(v[0])}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Return %</span>
                    <span className="font-semibold">{expectedReturn}%</span>
                  </div>
                  <Slider
                    value={[expectedReturn]}
                    min={5}
                    max={18}
                    step={0.5}
                    onValueChange={(v) => setExpectedReturn(v[0])}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Volatility σ</span>
                    <span className="font-semibold">{volatility}%</span>
                  </div>
                  <Slider
                    value={[volatility]}
                    min={0}
                    max={28}
                    step={1}
                    onValueChange={(v) => setVolatility(v[0])}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Inflation %</span>
                    <span className="font-semibold">{inflation}%</span>
                  </div>
                  <Slider
                    value={[inflation]}
                    min={2}
                    max={10}
                    step={0.5}
                    onValueChange={(v) => setInflation(v[0])}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">SWR %</span>
                    <span className="font-semibold">{swr}%</span>
                  </div>
                  <Slider
                    value={[swr]}
                    min={2.5}
                    max={5}
                    step={0.25}
                    onValueChange={(v) => setSwr(v[0])}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2 border border-border/70">
            <CardHeader className="p-4 pb-3 border-b flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-semibold flex items-center gap-2">
                  <TrendingUp className="size-4 text-emerald-400" />
                  Stochastic Wealth Cone (P10 Bear / P50 Median / P90 Bull)
                </CardTitle>
                <CardDescription className="text-xs">
                  Compares simulated market confidence bands against your inflation-adjusted FIRE corpus target
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-4">
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={fireResult.yearlyProjections}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#94A3B8' }}
                      tickFormatter={(v) => formatInrCompact(Number(v))}
                    />
                    <Tooltip
                      formatter={(val: any) => [formatInrCompact(Number(val)), '']}
                      contentStyle={{
                        backgroundColor: '#111318',
                        border: '1px solid rgba(255,255,255,0.12)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Area
                      type="monotone"
                      dataKey="p90"
                      name="P90 Bull Market"
                      stroke="#10B981"
                      fill="#10B981"
                      fillOpacity={0.12}
                      strokeWidth={1.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="p50"
                      name="P50 Median Path"
                      stroke="#38BDF8"
                      fill="#38BDF8"
                      fillOpacity={0.18}
                      strokeWidth={2.5}
                    />
                    <Area
                      type="monotone"
                      dataKey="p10"
                      name="P10 Bear Market"
                      stroke="#F59E0B"
                      fill="#F59E0B"
                      fillOpacity={0.08}
                      strokeWidth={1.5}
                    />
                    <Line
                      type="monotone"
                      dataKey="targetLine"
                      name="FIRE Target (Inflation-Adj)"
                      stroke="#F43F5E"
                      strokeDasharray="5 5"
                      strokeWidth={2}
                      dot={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </TabsContent>

      {/* TAB 2: INDIAN TAX REGIME OPTIMIZER */}
      <TabsContent value="tax" className="space-y-6">
        {/* Recommendation Banner */}
        <Card className="border border-emerald-500/40 bg-emerald-500/5">
          <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="size-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <ShieldCheck className="size-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-semibold text-foreground">
                    Recommended:{' '}
                    {taxComparison.recommendedRegime === 'new'
                      ? 'New Tax Regime (FY 2025–26)'
                      : taxComparison.recommendedRegime === 'old'
                      ? 'Old Tax Regime (With Deductions)'
                      : 'Either Regime (Equal Tax)'}
                  </h3>
                  {taxComparison.taxSavings > 0 && (
                    <Badge className="bg-emerald-600 text-white text-[10px]">
                      Save ₹{taxComparison.taxSavings.toLocaleString('en-IN')}/yr
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">{taxComparison.actionableTip}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Deduction Inputs */}
          <Card className="border border-border/70">
            <CardHeader className="p-4 pb-3 border-b">
              <CardTitle className="text-sm font-semibold">Income & Deductions Profile</CardTitle>
              <CardDescription className="text-xs">
                Pre-seeded from your annualized FinWise income & loan profile
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 space-y-3.5 text-xs">
              <div className="space-y-1">
                <label className="font-medium text-foreground">Annual Gross Income (₹)</label>
                <Input
                  type="number"
                  value={annualGross}
                  onChange={(e) => setAnnualGross(Math.max(0, Number(e.target.value) || 0))}
                  className="h-8 text-xs"
                />
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="font-medium text-foreground">Salaried (Standard Deduction)</span>
                <Switch checked={isSalaried} onCheckedChange={setIsSalaried} />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Section 80C (EPF/ELSS/PPF, max 1.5L)</span>
                  <span className="font-semibold">₹{ded80C.toLocaleString('en-IN')}</span>
                </div>
                <Slider
                  value={[ded80C]}
                  min={0}
                  max={150_000}
                  step={5000}
                  onValueChange={(v) => setDed80C(v[0])}
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Section 80D Health Insurance (max 50k)</span>
                  <span className="font-semibold">₹{ded80D.toLocaleString('en-IN')}</span>
                </div>
                <Slider
                  value={[ded80D]}
                  min={0}
                  max={50_000}
                  step={2500}
                  onValueChange={(v) => setDed80D(v[0])}
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">NPS 80CCD(1B) (max 50k)</span>
                  <span className="font-semibold">₹{nps80CCD1B.toLocaleString('en-IN')}</span>
                </div>
                <Slider
                  value={[nps80CCD1B]}
                  min={0}
                  max={50_000}
                  step={2500}
                  onValueChange={(v) => setNps80CCD1B(v[0])}
                />
              </div>

              <div className="space-y-1">
                <label className="text-muted-foreground">HRA Exemption (₹/yr)</label>
                <Input
                  type="number"
                  value={hraExemption}
                  onChange={(e) => setHraExemption(Math.max(0, Number(e.target.value) || 0))}
                  className="h-8 text-xs"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Sec 24(b) Home Loan Interest (max 2L)</span>
                  <span className="font-semibold">₹{homeLoan24B.toLocaleString('en-IN')}</span>
                </div>
                <Slider
                  value={[homeLoan24B]}
                  min={0}
                  max={200_000}
                  step={10_000}
                  onValueChange={(v) => setHomeLoan24B(v[0])}
                />
              </div>
            </CardContent>
          </Card>

          {/* Side-by-side Regime Cards */}
          <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4">
            {[taxComparison.newRegime, taxComparison.oldRegime].map((reg) => {
              const isWinner = taxComparison.recommendedRegime === reg.regime;
              return (
                <Tilt3DCard
                  key={reg.regime}
                  maxTiltDeg={6}
                  glowColor={isWinner ? 'rgba(16, 185, 129, 0.2)' : 'rgba(148, 163, 184, 0.1)'}
                  className="rounded-xl"
                >
                <Card
                  className={cn(
                    'h-full border transition-all',
                    isWinner
                      ? 'border-emerald-500/60 bg-emerald-500/5 shadow-md'
                      : 'border-border/70 bg-card'
                  )}
                >
                  <CardHeader className="p-4 pb-3 border-b flex flex-row items-center justify-between">
                    <div>
                      <CardTitle className="text-sm font-semibold">
                        {reg.regime === 'new' ? 'New Tax Regime (FY 25–26)' : 'Old Tax Regime'}
                      </CardTitle>
                      <CardDescription className="text-[11px]">
                        Effective tax rate: {reg.effectiveTaxRatePct}%
                      </CardDescription>
                    </div>
                    {isWinner && (
                      <Badge className="bg-emerald-600 text-white text-[10px]">
                        Optimal
                      </Badge>
                    )}
                  </CardHeader>
                  <CardContent className="p-4 space-y-2.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Gross Income</span>
                      <span className="font-medium">₹{reg.grossIncome.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Standard Deduction</span>
                      <span className="text-emerald-400">-₹{reg.standardDeduction.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Chapter VI-A / HRA / 24(b)</span>
                      <span className="text-emerald-400">-₹{reg.chapter6ADeductions.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-2">
                      <span className="font-medium">Taxable Income</span>
                      <span className="font-semibold">₹{reg.taxableIncome.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Slab Tax</span>
                      <span>₹{reg.slabTaxBeforeRebate.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Sec 87A Rebate / Relief</span>
                      <span className="text-emerald-400">-₹{reg.rebate87A.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">4% Health & Ed. Cess</span>
                      <span>₹{reg.cess4Pct.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between border-t border-border/60 pt-2.5 text-sm font-bold">
                      <span>Total Tax Liability</span>
                      <span className={isWinner ? 'text-emerald-400' : 'text-rose-400'}>
                        ₹{reg.totalTax.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-muted/40 flex justify-between items-center mt-2">
                      <span className="text-[11px] text-muted-foreground">Est. Monthly In-Hand</span>
                      <span className="font-bold text-foreground">
                        ₹{reg.inHandMonthly.toLocaleString('en-IN')}/mo
                      </span>
                    </div>
                  </CardContent>
                </Card>
                </Tilt3DCard>
              );
            })}
          </div>
        </div>
      </TabsContent>
    </Tabs>
  );
}

