'use client';

import React, { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';

interface Scene3DGlobeProps {
  className?: string;
}

interface Point3D {
  x: number;
  y: number;
  z: number;
  color: string;
  size: number;
}

/**
 * 60fps 3D perspective-projected wireframe financial constellation sphere + orbital rings.
 * Reacts to cursor movement with smooth angular damping and respects prefers-reduced-motion.
 */
export function Scene3DGlobe({ className }: Scene3DGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = 0;
    let height = 0;

    // Generate Fibonacci sphere points for even 3D distribution
    const nodeCount = 54;
    const points: Point3D[] = [];
    const palette = ['#10B981', '#14B8A6', '#38BDF8', '#8B5CF6'];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < nodeCount; i++) {
      const y = 1 - (i / (nodeCount - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      points.push({
        x: Math.cos(theta) * radiusAtY,
        y,
        z: Math.sin(theta) * radiusAtY,
        color: palette[i % palette.length],
        size: i % 5 === 0 ? 3.2 : 2.1,
      });
    }

    // Orbiting satellite nodes
    const orbitNodes = Array.from({ length: 16 }, (_, idx) => ({
      angle: (idx / 16) * Math.PI * 2,
      tilt: idx % 2 === 0 ? 0.48 : -0.52,
      radius: idx % 2 === 0 ? 1.32 : 1.44,
      color: idx % 2 === 0 ? '#10B981' : '#38BDF8',
    }));

    let rotY = 0;
    let rotX = 0.28;
    let targetOffsetX = 0;
    let targetOffsetY = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
      targetOffsetX = ny * 0.45;
      targetOffsetY = nx * 0.65;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const cx = width / 2;
      const cy = height / 2;
      const baseRadius = Math.min(width, height) * 0.31;
      const fov = baseRadius * 3.4;

      if (!prefersReducedMotion) {
        rotY += 0.0055;
      }

      const curRotX = rotX + targetOffsetX * 0.4;
      const curRotY = rotY + targetOffsetY * 0.5;

      const cosY = Math.cos(curRotY);
      const sinY = Math.sin(curRotY);
      const cosX = Math.cos(curRotX);
      const sinX = Math.sin(curRotX);

      // Transform sphere vertices
      const projected = points.map((p) => {
        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.z * cosY + p.x * sinY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + p.y * sinX;

        const px3 = x1 * baseRadius;
        const py3 = y2 * baseRadius;
        const pz3 = z2 * baseRadius;

        const scale = fov / (fov + pz3 + baseRadius * 0.4);
        return {
          sx: cx + px3 * scale,
          sy: cy + py3 * scale,
          z: pz3,
          scale,
          color: p.color,
          size: p.size,
        };
      });

      // Ambient central radial glow
      const glow = ctx.createRadialGradient(cx, cy, baseRadius * 0.1, cx, cy, baseRadius * 1.55);
      glow.addColorStop(0, 'rgba(16, 185, 129, 0.16)');
      glow.addColorStop(0.5, 'rgba(56, 189, 248, 0.06)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.55, 0, Math.PI * 2);
      ctx.fill();

      // Draw constellation edges between nearby 3D points
      ctx.lineWidth = 0.85;
      for (let i = 0; i < projected.length; i++) {
        for (let j = i + 1; j < projected.length; j++) {
          const a = projected[i];
          const b = projected[j];
          const dx = a.sx - b.sx;
          const dy = a.sy - b.sy;
          const distSq = dx * dx + dy * dy;
          const maxDist = baseRadius * 0.62;
          if (distSq < maxDist * maxDist) {
            const avgDepth = (a.z + b.z) / (2 * baseRadius);
            const depthAlpha = Math.max(0.06, Math.min(0.38, 0.24 - avgDepth * 0.16));
            ctx.strokeStyle = `rgba(16, 185, 129, ${depthAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
            ctx.stroke();
          }
        }
      }

      // Draw orbiting rings
      orbitNodes.forEach((orb, idx) => {
        const a = orb.angle + (prefersReducedMotion ? 0 : rotY * (idx % 2 === 0 ? 1.5 : -1.2));
        const ox = Math.cos(a) * orb.radius * baseRadius;
        const oz = Math.sin(a) * orb.radius * baseRadius;
        const oy = Math.sin(a) * Math.sin(orb.tilt) * orb.radius * baseRadius;

        const yTilt = oy * cosX - oz * sinX;
        const zTilt = oz * cosX + oy * sinX;
        const scale = fov / (fov + zTilt + baseRadius * 0.4);
        const sx = cx + ox * scale;
        const sy = cy + yTilt * scale;

        ctx.fillStyle = orb.color;
        ctx.globalAlpha = zTilt < 0 ? 0.9 : 0.35;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Depth-sort sphere vertices back-to-front
      const sorted = [...projected].sort((a, b) => b.z - a.z);
      for (const pt of sorted) {
        const alpha = Math.max(0.25, Math.min(1, 0.72 - (pt.z / baseRadius) * 0.38));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, pt.size * pt.scale, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!prefersReducedMotion) {
        animId = requestAnimationFrame(render);
      }
    };

    render();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('pointer-events-none select-none', className)}
    />
  );
}

