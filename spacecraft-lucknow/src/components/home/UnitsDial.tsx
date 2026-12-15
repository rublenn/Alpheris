"use client";

import { useEffect, useRef, useState } from "react";

const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);

/** The next round number above `value` (1, 2, 2.5, 5 × a power of ten), for the dial's full circle. */
function nextMilestone(value: number) {
  const mag = 10 ** Math.floor(Math.log10(Math.max(value, 1)));
  for (const step of [1, 2, 2.5, 5, 10]) if (step * mag > value) return step * mag;
  return 10 * mag;
}

const SIZE = 260;
const C = SIZE / 2;

/**
 * "Units sold till date" as a clock face: the number counts up and the hand
 * sweeps round to show how close we are to the next milestone. Pure SVG, runs
 * once when it scrolls into view, and stays still for reduced-motion users.
 */
export function UnitsDial({ value, label, note }: { value: number; label: string; note: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [t, setT] = useState(0); // 0 → 1 animation progress
  const goal = nextMilestone(value);
  const share = value / goal;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      frame = requestAnimationFrame(() => setT(1));
      return () => cancelAnimationFrame(frame);
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        const start = performance.now();
        const tick = (now: number) => {
          const p = Math.min(1, (now - start) / 2200);
          setT(1 - (1 - p) ** 3); // ease out
          if (p < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  const shown = Math.round(value * t);
  const angle = share * t * 360; // long hand: progress to the milestone
  const sweep = (share * t * 360 * Math.PI) / 180;
  const r = 104;
  const arcEnd = { x: C + r * Math.sin(sweep), y: C - r * Math.cos(sweep) };

  return (
    <div ref={ref} className="flex flex-col items-center text-center">
      <div className="relative" style={{ width: SIZE, height: SIZE }}>
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} width={SIZE} height={SIZE} role="img" aria-label={`${label}: ${fmt(value)}`}>
          {/* face */}
          <circle cx={C} cy={C} r={C - 4} className="fill-white stroke-line" strokeWidth="1.5" />
          <circle cx={C} cy={C} r={C - 14} className="fill-none stroke-line" strokeWidth="1" />
          {/* progress arc to the next milestone */}
          {share * t > 0.002 && (
            <path
              d={`M ${C} ${C - r} A ${r} ${r} 0 ${share * t > 0.5 ? 1 : 0} 1 ${arcEnd.x} ${arcEnd.y}`}
              className="fill-none stroke-accent"
              strokeWidth="6"
              strokeLinecap="round"
            />
          )}
          {/* minute and hour ticks */}
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0;
            const a = (i * 6 * Math.PI) / 180;
            const r1 = C - 18;
            const r2 = r1 - (major ? 12 : 5);
            return (
              <line
                key={i}
                x1={C + r1 * Math.sin(a)}
                y1={C - r1 * Math.cos(a)}
                x2={C + r2 * Math.sin(a)}
                y2={C - r2 * Math.cos(a)}
                className={major ? "stroke-ink" : "stroke-muted/50"}
                strokeWidth={major ? 2 : 1}
                strokeLinecap="round"
              />
            );
          })}
          {/* hour hand: one slow turn per milestone ×12, like a real clock */}
          <line
            x1={C}
            y1={C + 10}
            x2={C}
            y2={C - 52}
            className="stroke-ink"
            strokeWidth="5"
            strokeLinecap="round"
            transform={`rotate(${angle / 12} ${C} ${C})`}
          />
          {/* minute hand: progress to the next milestone */}
          <line
            x1={C}
            y1={C + 16}
            x2={C}
            y2={C - 86}
            className="stroke-accent-deep"
            strokeWidth="2.5"
            strokeLinecap="round"
            transform={`rotate(${angle} ${C} ${C})`}
          />
          <circle cx={C} cy={C} r="6" className="fill-accent-deep" />
          <circle cx={C} cy={C} r="2" className="fill-white" />
        </svg>
        {/* the number, under the centre so the hands don't cover it */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[22%] flex flex-col items-center">
          <span className="rounded-sm bg-white/90 px-2 font-display text-[1.9rem] leading-none text-ink tabular-nums">{fmt(shown)}+</span>
        </div>
      </div>
      <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.22em] text-ink">{label}</p>
      {note && <p className="mt-1.5 max-w-[260px] text-[13px] text-muted">{note}</p>}
      <p className="mt-2 text-[12px] text-muted">Next milestone: {fmt(goal)}</p>
    </div>
  );
}
