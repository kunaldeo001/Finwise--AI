'use client';

import React, { useRef, useState } from 'react';
import { cn } from '@/lib/utils';

interface Tilt3DCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTiltDeg?: number;
  glowColor?: string;
  enableGlare?: boolean;
}

/**
 * Interactive GPU-accelerated 3D perspective tilt wrapper with cursor-tracking specular glare.
 */
export function Tilt3DCard({
  children,
  className,
  maxTiltDeg = 8,
  glowColor = 'rgba(16, 185, 129, 0.16)',
  enableGlare = true,
  ...props
}: Tilt3DCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;

    const ry = (px - 0.5) * 2 * maxTiltDeg;
    const rx = (0.5 - py) * 2 * maxTiltDeg;

    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={cn('relative perspective-1000', className)}
      {...props}
    >
      <div
        className="relative h-full w-full preserve-3d transition-transform duration-200 ease-out will-change-transform"
        style={{
          transform: tilt.active
            ? `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateZ(4px)`
            : 'rotateX(0deg) rotateY(0deg) translateZ(0px)',
        }}
      >
        {children}

        {enableGlare && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
            style={{
              opacity: tilt.active ? 1 : 0,
              background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, ${glowColor}, transparent 70%)`,
            }}
          />
        )}
      </div>
    </div>
  );
}

