import { PageHeader } from '@/components/page-header';
import { WealthLabDashboard } from '@/components/wealth-lab/wealth-lab-dashboard';

export default function WealthLabPage() {
  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto pb-10">
      <PageHeader
        title="Wealth & Tax Intelligence Lab"
        description="Stochastic Monte Carlo FIRE simulations and FY 2025–26 Indian Income Tax Regime optimization."
      />
      <WealthLabDashboard />
    </div>
  );
}

