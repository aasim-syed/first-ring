"use client";

// Manim-style axes + curve: panic(t). The curve draws itself in as data arrives.

import { motion } from "motion/react";

export function PanicPlot({
  series,
  maxT = 240,
  className,
  markers = [],
}: {
  series: { t: number; panic: number }[];
  maxT?: number;
  className?: string;
  /** Moments to flag on the curve, e.g. where the dispatcher rushed the caller. */
  markers?: { t: number; panic: number; tone: string }[];
}) {
  const W = 520;
  const H = 220;
  const P = { l: 44, r: 16, t: 16, b: 34 };
  const tMax = Math.max(maxT, ...series.map((s) => s.t + 10));
  const x = (t: number) => P.l + (t / tMax) * (W - P.l - P.r);
  const y = (p: number) => P.t + (1 - p / 100) * (H - P.t - P.b);

  // Smooth curve through points (Catmull-Rom → Bézier).
  const pts = series.map((s) => [x(s.t), y(s.panic)] as const);
  let d = "";
  pts.forEach(([px, py], i) => {
    if (i === 0) return (d = `M ${px} ${py}`);
    const [x0, y0] = pts[Math.max(0, i - 2)];
    const [x1, y1] = pts[i - 1];
    const [x3, y3] = pts[Math.min(pts.length - 1, i + 1)];
    const c1x = x1 + (px - x0) / 6;
    const c1y = y1 + (py - y0) / 6;
    const c2x = px - (x3 - x1) / 6;
    const c2y = py - (y3 - y1) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${px} ${py}`;
  });
  const last = pts.at(-1);
  const lastPanic = series.at(-1)?.panic ?? 0;
  const color = lastPanic >= 70 ? "var(--m-red)" : lastPanic >= 40 ? "var(--m-yellow)" : "var(--m-blue)";

  const xticks = Array.from({ length: Math.floor(tMax / 60) + 1 }, (_, i) => i * 60);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} role="img" aria-label="Caller panic over time">
      <defs>
        <linearGradient id="panicFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.25" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* danger band */}
      <rect x={P.l} y={y(100)} width={W - P.l - P.r} height={y(70) - y(100)} fill="var(--m-red)" opacity="0.06" />
      {/* axes */}
      <line x1={P.l} y1={y(0)} x2={W - P.r} y2={y(0)} stroke="#ece9e1" strokeOpacity="0.7" strokeWidth="1.5" />
      <line x1={P.l} y1={y(0)} x2={P.l} y2={P.t - 4} stroke="#ece9e1" strokeOpacity="0.7" strokeWidth="1.5" />
      {[0, 50, 100].map((p) => (
        <g key={p}>
          <line x1={P.l - 4} x2={P.l} y1={y(p)} y2={y(p)} stroke="#ece9e1" strokeOpacity="0.6" />
          <text x={P.l - 8} y={y(p) + 4} textAnchor="end" className="fill-muted-foreground font-mono" fontSize="10">{p}</text>
        </g>
      ))}
      {xticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(0) + 4} stroke="#ece9e1" strokeOpacity="0.6" />
          <text x={x(t)} y={y(0) + 16} textAnchor="middle" className="fill-muted-foreground font-mono" fontSize="10">{t}s</text>
        </g>
      ))}
      <text x={W - P.r} y={y(0) + 30} textAnchor="end" className="math fill-foreground" fontSize="13">t</text>
      <text x={P.l + 6} y={P.t + 4} className="math fill-foreground" fontSize="13">panic(t)</text>

      {d && (
        <>
          <path d={`${d} L ${last![0]} ${y(0)} L ${pts[0][0]} ${y(0)} Z`} fill="url(#panicFill)" />
          <motion.path
            key={series.length}
            d={d}
            fill="none"
            stroke={color}
            strokeWidth="3"
            strokeLinecap="round"
            initial={{ pathLength: series.length > 1 ? 0.85 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.8, ease: "easeInOut" }}
          />
          {markers.map((m, i) => (
            <g key={i}>
              <circle cx={x(m.t)} cy={y(m.panic)} r="6" fill="var(--m-red)" fillOpacity="0.25" stroke="var(--m-red)" strokeWidth="1.5" />
              <title>{`${m.t}s: ${m.tone}, the caller's panic jumped here`}</title>
            </g>
          ))}
          <motion.circle cx={last![0]} cy={last![1]} r="5" fill={color} animate={{ r: [5, 8, 5] }} transition={{ repeat: Infinity, duration: 1.4 }} />
        </>
      )}
    </svg>
  );
}
