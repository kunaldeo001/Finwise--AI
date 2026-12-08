'use client';

import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Sparkles, ArrowRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useFinwiseData } from '@/hooks/use-finwise-data';
import { addBudget, addGoal, addTransaction } from '@/lib/finance/firestore-service';
import { useToast } from '@/hooks/use-toast';

export function SmartOnboardingDialog() {
  const finwise = useFinwiseData();
  const { toast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState(1);
  const [isSaving, setIsSaving] = useState(false);

  const [income, setIncome] = useState('85000');
  const [expenses, setExpenses] = useState('48000');
  const [liquidSavings, setLiquidSavings] = useState('120000');
  const [primaryGoal, setPrimaryGoal] = useState('Emergency Fund');

  useEffect(() => {
    if (finwise.isLoading) return;
    // Auto-open onboarding only for freshly authenticated users with an empty ledger
    if (!finwise.isAuthenticated || finwise.transactions.length > 0) return;
    const hasSeen = localStorage.getItem('finwise_onboarding_seen');
    if (!hasSeen) {
      setIsOpen(true);
    }
  }, [finwise.isLoading, finwise.isAuthenticated, finwise.transactions.length]);

  const handleFinish = async () => {
    setIsSaving(true);
    localStorage.setItem('finwise_onboarding_seen', 'true');
    localStorage.setItem(
      'finwise_user_profile_quick',
      JSON.stringify({ income, expenses, liquidSavings, primaryGoal })
    );

    if (finwise.isAuthenticated && finwise.firestore && finwise.user?.uid) {
      try {
        const monthlyIncome = Math.max(0, Number(income) || 0);
        const monthlyExpenses = Math.max(0, Number(expenses) || 0);
        const currentSaved = Math.max(0, Number(liquidSavings) || 0);
        const todayStr = new Date().toISOString().substring(0, 10);

        if (monthlyIncome > 0) {
          await addTransaction(finwise.firestore, finwise.user.uid, {
            date: todayStr,
            amount: monthlyIncome,
            type: 'income',
            category: 'Salary',
            merchant: 'Monthly Income Baseline',
            description: 'Initialized during Smart Onboarding',
            paymentMethod: 'Net Banking',
            isRecurring: true,
          });
        }

        if (monthlyExpenses > 0) {
          await addBudget(finwise.firestore, finwise.user.uid, {
            category: 'Food & Dining',
            limit: Math.round(monthlyExpenses * 0.25),
            period: 'monthly',
            alertThresholdPercent: 80,
          });
        }

        const targetDate = new Date();
        targetDate.setFullYear(targetDate.getFullYear() + 1);
        const goalCategory =
          primaryGoal === 'Emergency Fund'
            ? 'Emergency Fund'
            : primaryGoal === 'Retirement / FIRE'
            ? 'Retirement'
            : primaryGoal === 'Home Downpayment'
            ? 'House'
            : primaryGoal === 'Higher Education'
            ? 'Education'
            : 'Investment';

        await addGoal(finwise.firestore, finwise.user.uid, {
          name: primaryGoal,
          targetAmount: Math.max(currentSaved + 150000, Math.round(monthlyExpenses * 6) || 300000),
          currentAmount: currentSaved,
          targetDate: targetDate.toISOString().substring(0, 10),
          monthlyContribution: Math.max(5000, Math.round(Math.max(0, monthlyIncome - monthlyExpenses) * 0.4)),
          category: goalCategory,
          status: 'active',
          priority: 'high',
        });

        toast({
          title: 'Workspace Initialized',
          description: `Seeded your ${primaryGoal} goal and starter budget from onboarding.`,
        });
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'Onboarding Seed Warning',
          description: err?.message || 'Profile saved locally.',
        });
      }
    }

    setIsSaving(false);
    setIsOpen(false);
  };

  const handleSkip = () => {
    localStorage.setItem('finwise_onboarding_seen', 'true');
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogContent className="max-w-md p-6">
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <div className="size-7 rounded-lg bg-accent/20 flex items-center justify-center text-accent">
              <Sparkles className="size-4" />
            </div>
            <DialogTitle className="text-lg">Welcome to FinWise AI</DialogTitle>
          </div>
          <DialogDescription className="text-xs">
            Personalize your AI copilot and baseline financial metrics in 30 seconds. All fields are optional.
          </DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-foreground">Estimated Monthly Income (₹)</label>
              <Input
                type="number"
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                placeholder="e.g. 85000"
              />
              <span className="text-[10px] text-muted-foreground">Salary, freelancing, or business income.</span>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground">Typical Monthly Expenses (₹)</label>
              <Input
                type="number"
                value={expenses}
                onChange={(e) => setExpenses(e.target.value)}
                placeholder="e.g. 48000"
              />
              <span className="text-[10px] text-muted-foreground">Rent, food, EMI, utilities, and lifestyle.</span>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4 py-2 text-xs">
            <div className="space-y-1.5">
              <label className="font-semibold text-foreground">What is your primary financial goal?</label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  'Emergency Fund',
                  'Retirement / FIRE',
                  'Debt Payoff',
                  'Home Downpayment',
                  'Stock Portfolio',
                  'Higher Education',
                ].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setPrimaryGoal(g)}
                    className={`p-2.5 rounded-lg border text-left text-xs transition-all ${
                      primaryGoal === g
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-400 font-semibold'
                        : 'border-border/60 hover:bg-muted/40 text-foreground'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-foreground">Current Liquid Savings (₹)</label>
              <Input
                type="number"
                value={liquidSavings}
                onChange={(e) => setLiquidSavings(e.target.value)}
                placeholder="e.g. 120000"
              />
              <span className="text-[10px] text-muted-foreground">Emergency buffer held in bank accounts.</span>
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground bg-muted/30 p-2.5 rounded-lg border border-border/40">
          <ShieldCheck className="size-4 text-emerald-400 shrink-0" />
          <span>Your data is stored locally / in your private Firestore sandbox. Never sold or shared.</span>
        </div>

        <DialogFooter className="flex flex-row items-center justify-between sm:justify-between w-full pt-2">
          <Button variant="ghost" size="sm" onClick={handleSkip} className="text-xs h-8 text-muted-foreground">
            Skip for Now
          </Button>

          <div className="flex items-center gap-2">
            {step === 1 ? (
              <Button size="sm" onClick={() => setStep(2)} className="text-xs h-8 gap-1">
                Next <ArrowRight className="size-3" />
              </Button>
            ) : (
              <Button size="sm" onClick={handleFinish} disabled={isSaving} className="text-xs h-8 gap-1 bg-accent text-accent-foreground">
                <CheckCircle2 className="size-3" /> {isSaving ? 'Initializing...' : 'Initialize Workspace'}
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
