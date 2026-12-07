import {
  BarChart3,
  Briefcase,
  ClipboardList,
  Globe2,
  Layers,
  Lightbulb,
  Presentation,
  Scale,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { AgentKey } from '../../shared/types';

export interface AgentVisualTheme {
  icon: React.ComponentType<{ className?: string }>;
  gradientBg: string;
  softBg: string;
  borderAccent: string;
  textAccent: string;
  iconBg: string;
  iconColor: string;
  glowShadow: string;
  hexPrimary: string;
  hexSecondary: string;
}

/**
 * Modern Indian Enterprise Agent Palette: strictly Marigold Yellow, Lotus Pink, and Mint/Leaf Light Green.
 * Zero purple, violet, indigo, or fuchsia.
 */
export const AGENT_VISUAL_THEMES: Record<AgentKey, AgentVisualTheme> = {
  idea_expansion: {
    icon: Lightbulb,
    gradientBg: 'from-amber-400 to-yellow-500',
    softBg: 'bg-amber-50',
    borderAccent: 'border-amber-200',
    textAccent: 'text-amber-800',
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(234,179,8,0.45)]',
    hexPrimary: '#CA8A04',
    hexSecondary: '#EAB308',
  },
  market_research: {
    icon: Globe2,
    gradientBg: 'from-emerald-500 to-green-600',
    softBg: 'bg-green-50',
    borderAccent: 'border-green-200',
    textAccent: 'text-green-800',
    iconBg: 'bg-green-100',
    iconColor: 'text-green-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(22,163,74,0.4)]',
    hexPrimary: '#16A34A',
    hexSecondary: '#22C55E',
  },
  competitor_analysis: {
    icon: Scale,
    gradientBg: 'from-pink-500 to-rose-600',
    softBg: 'bg-pink-50',
    borderAccent: 'border-pink-200',
    textAccent: 'text-pink-800',
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(219,39,119,0.4)]',
    hexPrimary: '#DB2777',
    hexSecondary: '#F43F5E',
  },
  feasibility_analysis: {
    icon: BarChart3,
    gradientBg: 'from-green-600 to-emerald-600',
    softBg: 'bg-emerald-50',
    borderAccent: 'border-emerald-200',
    textAccent: 'text-emerald-800',
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(21,128,61,0.4)]',
    hexPrimary: '#15803D',
    hexSecondary: '#4ADE80',
  },
  mvp_architecture: {
    icon: Layers,
    gradientBg: 'from-yellow-500 to-amber-600',
    softBg: 'bg-yellow-50',
    borderAccent: 'border-yellow-200',
    textAccent: 'text-amber-900',
    iconBg: 'bg-yellow-100',
    iconColor: 'text-amber-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(202,138,4,0.4)]',
    hexPrimary: '#D97706',
    hexSecondary: '#FACC15',
  },
  mvp_prototyping: {
    icon: ClipboardList,
    gradientBg: 'from-emerald-500 to-lime-600',
    softBg: 'bg-lime-50',
    borderAccent: 'border-lime-200',
    textAccent: 'text-green-800',
    iconBg: 'bg-green-100',
    iconColor: 'text-green-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(34,197,94,0.4)]',
    hexPrimary: '#22C55E',
    hexSecondary: '#86EFAC',
  },
  pitch_deck: {
    icon: Presentation,
    gradientBg: 'from-pink-600 to-rose-500',
    softBg: 'bg-rose-50',
    borderAccent: 'border-rose-200',
    textAccent: 'text-rose-800',
    iconBg: 'bg-pink-100',
    iconColor: 'text-pink-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(190,24,93,0.4)]',
    hexPrimary: '#BE185D',
    hexSecondary: '#F472B6',
  },
  investor_feedback: {
    icon: Briefcase,
    gradientBg: 'from-amber-500 to-pink-600',
    softBg: 'bg-amber-50',
    borderAccent: 'border-amber-200',
    textAccent: 'text-stone-900',
    iconBg: 'bg-rose-100',
    iconColor: 'text-rose-800',
    glowShadow: 'shadow-[0_4px_16px_-4px_rgba(190,24,93,0.35)]',
    hexPrimary: '#E11D48',
    hexSecondary: '#EAB308',
  },
};

/**
 * Smooth numeric counter animation with tabular numerals and reduced-motion respect.
 */
export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  durationMs = 650,
  className = '',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(prefersReducedMotion ? value : 0);
  const prevRef = useRef(0);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplay(value);
      prevRef.current = value;
      return;
    }

    const startVal = prevRef.current;
    const delta = value - startVal;
    if (delta === 0) {
      setDisplay(value);
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + delta * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevRef.current = value;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [value, durationMs, prefersReducedMotion]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
}

/**
 * Subtle warm light-canvas geometric network for Landing Hero (Marigold, Lotus Pink, Leaf Green).
 */
export function NeuralNetworkCanvas({ className = '' }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;

    const colors = ['#EAB308', '#DB2777', '#22C55E', '#F472B6', '#CA8A04'];

    interface Node {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      color: string;
    }

    let nodes: Node[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = width < 640 ? 18 : width < 1024 ? 26 : 36;
      nodes = Array.from({ length: count }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.28,
        vy: (Math.random() - 0.5) * 0.28,
        r: 1.8 + (i % 3) * 0.6,
        color: colors[i % colors.length],
      }));
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    const maxDist = 135;

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReducedMotion) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > width) a.vx *= -1;
          if (a.y < 0 || a.y > height) a.vy *= -1;
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * 0.16;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.strokeStyle = `rgba(190, 24, 93, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.globalAlpha = 0.45;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [prefersReducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    />
  );
}

/**
 * Staggered scroll/mount animated container using transform & opacity only.
 */
export function StaggerCard({
  children,
  index = 0,
  className = '',
}: {
  children: React.ReactNode;
  index?: number;
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{
        duration: 0.24,
        delay: Math.min(index * 0.04, 0.25),
        ease: [0.16, 1, 0.3, 1],
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Compact loading skeleton matching dashboard geometry.
 */
export function ShimmerSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <div className="bg-white border border-stone-200 rounded-xl p-5 space-y-4">
      <div className="space-y-2 animate-pulse">
        <div className="h-3.5 w-32 rounded bg-amber-100" />
        <div className="h-6 w-2/5 rounded bg-stone-200" />
        <div className="h-3.5 w-3/4 rounded bg-stone-100" />
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse">
        {Array.from({ length: cards }).map((_, i) => (
          <div
            key={i}
            className="h-20 rounded-lg bg-stone-50 border border-stone-200/70"
          />
        ))}
      </div>
    </div>
  );
}
