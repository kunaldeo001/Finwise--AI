'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  RotateCw,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  ArrowUpRight,
  FlaskConical,
  Calculator,
  Cpu,
} from 'lucide-react';
import { useFinwiseData } from '@/hooks/use-finwise-data';
import { cn } from '@/lib/utils';

/**
 * Interactive 3D metallic FinWise Wealth Pass card:
 * - Cursor-tracking 3D perspective tilt + specular holographic glare
 * - Click-to-flip 180deg along Y-axis revealing live Asset/Liability breakdown & quick-jump actions
 */
export function WealthCard3D() {
  const { totals, healthScore, user, isDemo } = useFinwiseData();
  const cardRef = useRef<HTMLDivElement>(null);

  const [isFlipped, setIsFlipped] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const ry = (px - 0.5) * 16;
    const rx = (0.5 - py) * 14;
    setTilt({ rx, ry, gx: px * 100, gy: py * 100, active: true });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const holderName =
    user?.displayName || (isDemo ? 'DEMO WORKSPACE' : 'FINWISE MEMBER');

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="perspective-1200 w-full"
    >
      <div
        onClick={() => setIsFlipped((prev) => !prev)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsFlipped((prev) => !prev);
          }
        }}
        aria-label="Interactive 3D Wealth Pass. Press to flip between Net Worth summary and Asset/Liability breakdown."
        className="relative h-[220px] w-full cursor-pointer preserve-3d transition-transform duration-700 ease-out will-change-transform focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-2xl"
        style={{
          transform: `${isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'} rotateX(${
            tilt.active ? tilt.rx.toFixed(2) : '0'
          }deg) rotateY(${tilt.active ? (isFlipped ? -tilt.ry : tilt.ry).toFixed(2) : '0'}deg)`,
        }}
      >
        {/* FRONT FACE: Metallic Black/Emerald Wealth Pass */}
        <div
          className={cn(
            'backface-hidden absolute inset-0 rounded-2xl p-5 overflow-hidden',
            'border border-emerald-500/35 shadow-[0_20px_50px_-15px_rgba(16,185,129,0.28)]',
            'bg-[radial-gradient(ellipse_at_top_right,_rgba(16,185,129,0.22),_transparent_55%),linear-gradient(135deg,#0f1218_0%,#151b23_48%,#0a0d12_100%)]',
            'flex flex-col justify-between'
          )}
        >
          {/* Animated Shimmer Sweep */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer-sweep"
          />

          {/* Cursor-following Holographic Specular Glare */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-300"
            style={{
              opacity: tilt.active ? 1 : 0,
              background: `radial-gradient(320px circle at ${tilt.gx}% ${tilt.gy}%, rgba(16, 185, 129, 0.24), transparent 65%)`,
            }}
          />

          {/* Top Row */}
          <div className="relative flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="size-8 rounded-lg bg-gradient-to-br from-emerald-400/25 to-teal-500/10 border border-emerald-400/40 flex items-center justify-center shadow-inner">
                <Cpu className="size-4 text-emerald-300" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">
                  FinWise Obsidian Pass
                </div>
                <div className="text-[11px] text-zinc-400 font-medium flex items-center gap-1">
                  <ShieldCheck className="size-3 text-emerald-400" />
                  Health Score: <span className="text-white font-semibold">{healthScore.overallScore}/100</span>
                </div>
              </div>
            </div>

            <Badge
              variant="outline"
              className="text-[10px] border-white/15 bg-white/5 text-zinc-300 gap-1"
            >
              <RotateCw className="size-2.5" />
              Flip 3D
            </Badge>
          </div>

          {/* Center Net Worth */}
          <div className="relative">
            <div className="text-[10px] uppercase tracking-widest text-zinc-400 font-medium">
              Verified Net Worth
            </div>
            <div className="flex items-baseline gap-2.5 mt-0.5">
              <span className="text-3xl font-extrabold tracking-tight text-white tabular-nums">
                ₹{totals.netWorth.toLocaleString('en-IN')}
              </span>
              <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-emerald-400">
                <ArrowUpRight className="size-3.5" />
                +{totals.netWorthChangePct}%
              </span>
            </div>
          </div>

          {/* Bottom Metadata */}
          <div className="relative flex items-end justify-between text-xs">
            <div>
              <div className="text-[9px] uppercase tracking-widest text-zinc-500">Workspace</div>
              <div className="font-semibold tracking-wider text-zinc-200 uppercase text-[11px] truncate max-w-[160px]">
                {holderName}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[9px] uppercase tracking-widest text-zinc-500">Savings Velocity</div>
              <div className="font-bold text-teal-300 tabular-nums">
                {totals.savingsRate.toFixed(1)}% / mo
              </div>
            </div>
          </div>
        </div>

        {/* BACK FACE: Balance Sheet & Quick Launch */}
        <div
          className={cn(
            'backface-hidden rotate-y-180 absolute inset-0 rounded-2xl p-5 overflow-hidden',
            'border border-sky-500/35 shadow-[0_20px_50px_-15px_rgba(56,189,248,0.22)]',
            'bg-[radial-gradient(ellipse_at_bottom_left,_rgba(56,189,248,0.18),_transparent_55%),linear-gradient(135deg,#0d1117_0%,#141a24_50%,#090c10_100%)]',
            'flex flex-col justify-between'
          )}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
              <Sparkles className="size-3.5" />
              Live Balance Sheet Snapshot
            </div>
            <Badge
              variant="outline"
              className="text-[10px] border-white/15 bg-white/5 text-zinc-300 gap-1"
            >
              <RotateCw className="size-2.5" />
              Front
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="text-[10px] text-zinc-400">Total Assets</div>
              <div className="font-bold text-emerald-400 tabular-nums mt-0.5">
                ₹{totals.totalAssets.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="text-[10px] text-zinc-400">Liabilities</div>
              <div className="font-bold text-rose-400 tabular-nums mt-0.5">
                ₹{totals.totalLiabilities.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
              <div className="text-[10px] text-zinc-400">Monthly Surplus</div>
              <div className="font-bold text-sky-400 tabular-nums mt-0.5">
                ₹{totals.netSavings.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-2 pt-1"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              size="sm"
              asChild
              className="h-7 text-[11px] flex-1 bg-emerald-600 hover:bg-emerald-500 text-white gap-1"
            >
              <Link href="/wealth-lab">
                <FlaskConical className="size-3" />
                Open Wealth & Tax Lab
              </Link>
            </Button>
            <Button
              size="sm"
              variant="outline"
              asChild
              className="h-7 text-[11px] flex-1 border-white/15 bg-white/5 hover:bg-white/10 text-zinc-200 gap-1"
            >
              <Link href="/simulator">
                <Calculator className="size-3" />
                What-If Simulator
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

