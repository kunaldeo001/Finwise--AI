'use client';

import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import {
  Flame,
  Snowflake,
  Trophy,
  ArrowRight,
  CalendarCheck,
  TrendingDown,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { DebtItem } from '@/lib/types/finance';
import { calculateDebtPayoffStrategies } from '@/lib/finance/debt-strategy';
import { cn } from '@/lib/utils';

interface DebtStrategyLabProps {
  debts: DebtItem[];
}

export function DebtStrategyLab({ debts }: DebtStrategyLabProps) {
  const [extraSurplus, setExtraSurplus] = useState<number>(5000);
  const [activeMode, setActiveMode] = useState<'avalanche' | 'snowball'>('avalanche');

  const comparison = useMemo(
    () => calculateDebtPayoffStrategies(debts, extraSurplus),
    [debts, extraSurplus]
  );

  if (debts.length === 0) {
    return null;
  }

  const selectedResult =
    activeMode === 'avalanche' ? comparison.avalanche : comparison.snowball;

  return (
    <Card className="shadow-sm border border-border/70">
      <CardHeader className="p-4 sm:p-6 border-b bg-gradient-to-r from-emerald-500/5 via-card to-sky-500/5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <TrendingDown className="size-4 text-emerald-400" />
              Multi-Loan Avalanche vs. Snowball Optimizer
            </CardTitle>
            <CardDescription className="text-xs">
              Simulates month-by-month amortization across all {debts.length} loans with automatic EMI rollover when each debt clears.
            </CardDescription>
          </div>
          <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-400 bg-emerald-500/10 self-start sm:self-auto">
            {comparison.recommendedStrategy === 'avalanche'
              ? `Avalanche saves ₹${Math.abs(comparison.avalancheAdvantageInr).toLocaleString('en-IN')} more`
              : comparison.recommendedStrategy === 'snowball'
              ? `Snowball saves ₹${Math.abs(comparison.avalancheAdvantageInr).toLocaleString('en-IN')}`
              : 'Both strategies cost the same'}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-6">
        {/* Monthly Surplus Slider */}
        <div className="p-4 rounded-xl bg-muted/30 border border-border/60 space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs">
            <span className="font-medium text-foreground">
              Extra Monthly Debt-Busting Surplus (above ₹{comparison.totalBaseEmi.toLocaleString('en-IN')} base EMIs)
            </span>
            <span className="text-base font-bold text-emerald-400 tabular-nums">
              +₹{extraSurplus.toLocaleString('en-IN')}/mo
            </span>
          </div>
          <Slider
            value={[extraSurplus]}
            min={0}
            max={50000}
            step={1000}
            onValueChange={(v) => setExtraSurplus(v[0])}
            className="py-1.5"
          />
          <div className="flex justify-between text-[10px] text-muted-foreground">
            <span>₹0 (EMI Rollover Only)</span>
            <span>₹25,000/mo</span>
            <span>₹50,000/mo</span>
          </div>
        </div>

        {/* 3-Strategy Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Baseline */}
          <div className="p-4 rounded-xl border border-border/70 bg-card space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-muted-foreground">Baseline (Min EMIs)</span>
              <Badge variant="outline" className="text-[10px]">No Rollover</Badge>
            </div>
            <div className="text-xl font-bold tabular-nums">
              {comparison.baseline.totalMonths} mos
            </div>
            <p className="text-xs text-muted-foreground">
              Debt-free: <span className="font-medium text-foreground">{comparison.baseline.debtFreeDate}</span>
            </p>
            <p className="text-xs text-rose-400 font-medium tabular-nums">
              Interest: ₹{comparison.baseline.totalInterestPaid.toLocaleString('en-IN')}
            </p>
          </div>

          {/* Debt Snowball */}
          <button
            type="button"
            onClick={() => setActiveMode('snowball')}
            className={cn(
              'text-left p-4 rounded-xl border transition-all space-y-2',
              activeMode === 'snowball'
                ? 'border-sky-500/60 bg-sky-500/10 ring-1 ring-sky-500/30'
                : 'border-border/70 bg-card hover:border-sky-500/30'
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-400 flex items-center gap-1.5">
                <Snowflake className="size-3.5" />
                Debt Snowball
              </span>
              <Badge variant="outline" className="text-[10px] border-sky-500/30 text-sky-400">
                Quick Wins
              </Badge>
            </div>
            <div className="text-xl font-bold tabular-nums">
              {comparison.snowball.totalMonths} mos
              {comparison.snowball.monthsSavedVsBaseline > 0 && (
                <span className="text-xs font-medium text-emerald-400 ml-1.5">
                  (-{comparison.snowball.monthsSavedVsBaseline} mos)
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Debt-free: <span className="font-medium text-foreground">{comparison.snowball.debtFreeDate}</span>
            </p>
            <p className="text-xs text-emerald-400 font-medium tabular-nums">
              Saves ₹{comparison.snowball.interestSavedVsBaseline.toLocaleString('en-IN')} interest
            </p>
          </button>

          {/* Debt Avalanche */}
          <button
            type="button"
            onClick={() => setActiveMode('avalanche')}
            className={cn(
              'text-left p-4 rounded-xl border transition-all space-y-2',
              activeMode === 'avalanche'
                ? 'border-emerald-500/60 bg-emerald-500/10 ring-1 ring-emerald-500/30'
                : 'border-border/70 bg-card hover:border-emerald-500/30'
            )}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5">
                <Flame className="size-3.5" />
                Debt Avalanche
              </span>
              <Badge className="text-[10px] bg-emerald-600 text-white">
                Lowest Cost
              </Badge>
            </div>
            <div className="text-xl font-bold tabular-nums">
              {comparison.avalanche.totalMonths} mos
              {comparison.avalanche.monthsSavedVsBaseline > 0 && (
                <span className="text-xs font-medium text-emerald-400 ml-1.5">
                  (-{comparison.avalanche.monthsSavedVsBaseline} mos)
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Debt-free: <span className="font-medium text-foreground">{comparison.avalanche.debtFreeDate}</span>
            </p>
            <p className="text-xs text-emerald-400 font-medium tabular-nums">
              Saves ₹{comparison.avalanche.interestSavedVsBaseline.toLocaleString('en-IN')} interest
            </p>
          </button>
        </div>

        {/* Remaining Balance Payoff Curve + Payoff Sequence */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={comparison.timeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  tickFormatter={(v) => (v >= 100000 ? `₹${(v / 100000).toFixed(1)}L` : `₹${Math.round(v / 1000)}k`)}
                />
                <Tooltip
                  formatter={(value: any) => [`₹${Number(value).toLocaleString('en-IN')}`, '']}
                  contentStyle={{
                    backgroundColor: '#111318',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  type="monotone"
                  dataKey="baselineBalance"
                  name="Baseline"
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="snowballBalance"
                  name="Snowball"
                  stroke="#38BDF8"
                  strokeWidth={2}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="avalancheBalance"
                  name="Avalanche"
                  stroke="#10B981"
                  strokeWidth={2.5}
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Optimal Payoff Sequence */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                <Trophy className="size-3.5 text-amber-400" />
                {activeMode === 'avalanche' ? 'Avalanche' : 'Snowball'} Payoff Order
              </h4>
            </div>
            <div className="space-y-2">
              {selectedResult.payoffOrder.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-lg border border-border/60 bg-muted/20 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="size-5 rounded-full bg-emerald-500/15 text-emerald-400 font-bold text-[10px] flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground truncate">{item.name}</div>
                      <div className="text-[10px] text-muted-foreground">
                        {item.interestRate}% APR • ₹{item.startingBalance.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-semibold text-emerald-400 flex items-center gap-1 justify-end">
                      <CalendarCheck className="size-3" />
                      M{item.paidOffMonth}
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      ₹{item.interestPaid.toLocaleString('en-IN')} int.
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

