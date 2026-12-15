"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import "./ply-counters.css";

/*
 * "Building trust, layer by layer": reviews and units sold as two plywood
 * stacks. Each sheet stands for a fixed, real number of reviews or units, and
 * the plate under the stack says how many. Both stacks share one height scale
 * (logarithmic, so a big gap stays obvious without squashing the smaller stack
 * to nothing). The counts themselves are always shown as plain numbers.
 */

const MAX_SHEETS = 12;
const fmt = (n: number) => new Intl.NumberFormat("en-IN").format(n);
const SEEN_KEY = "sc-ply-seen";

/** Smallest round number (1, 2, 2.5, 5 × 10ⁿ, whole numbers only) that is ≥ n. */
function niceCeil(n: number) {
  if (n <= 1) return 1;
  const mag = 10 ** Math.floor(Math.log10(n));
  for (const step of [1, 2, 2.5, 5, 10]) {
    const v = step * mag;
    if (v >= n && Number.isInteger(v)) return v;
  }
  return 10 * mag;
}

/** How many sheets a value gets, and how much one sheet stands for. */
function layout(value: number, max: number) {
  if (value <= 0) return { sheets: 0, per: 1 };
  const share = max > 0 ? Math.log10(value + 1) / Math.log10(max + 1) : 1;
  const target = Math.max(1, Math.min(MAX_SHEETS, Math.round(MAX_SHEETS * Math.max(0.2, share ** 1.4))));
  const per = niceCeil(value / target);
  return { sheets: Math.ceil(value / per), per };
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Count a number up in place (text only, no React re-renders). */
function tween(el: HTMLElement | null, from: number, to: number, ms: number) {
  if (!el) return () => {};
  if (reducedMotion() || from === to) {
    el.textContent = fmt(to);
    return () => {};
  }
  let raf = 0;
  let t0 = 0;
  const step = (t: number) => {
    t0 ||= t;
    const p = Math.min(1, (t - t0) / ms);
    el.textContent = fmt(Math.round(from + (to - from) * (1 - (1 - p) ** 3)));
    if (p < 1) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

type Phase = "static" | "primed" | "intro" | "live";

type Metric = {
  id: "reviews" | "units";
  label: string;
  value: number;
  one: string;
  many: string;
  tone: "maple" | "walnut";
  sub?: React.ReactNode;
  empty?: string;
};

const JITTER = [0, 3, -2, 1, -3, 2, 0, -1, 3, -2, 1, -1];

function Stack({ m, sheets, per, phase, sinceLast }: { m: Metric; sheets: number; per: number; phase: Phase; sinceLast: number }) {
  const numRef = useRef<HTMLSpanElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const prev = useRef({ value: m.value, sheets });
  const [fresh, setFresh] = useState<number | null>(null); // first newly added sheet
  const [pop, setPop] = useState<{ text: string; key: number } | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [tap, setTap] = useState(0);
  const word = (n: number) => (n === 1 ? m.one : m.many);

  const announce = useCallback((text: string) => {
    if (reducedMotion()) return;
    setPop({ text, key: Date.now() });
  }, []);

  // Intro: count up from zero once, as the sheets drop in.
  useEffect(() => {
    if (phase === "primed" && numRef.current) numRef.current.textContent = "0";
    if (phase !== "intro") return;
    return tween(numRef.current, 0, m.value, 900 + sheets * 70);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per phase change
  }, [phase]);

  // Once the intro is over, show how much has been added since this visitor last looked.
  useEffect(() => {
    if (phase !== "live" || sinceLast <= 0) return;
    const id = requestAnimationFrame(() => announce(`+${fmt(sinceLast)} since your last visit`));
    return () => cancelAnimationFrame(id);
  }, [phase, sinceLast, announce]);

  // A real increase while the page is open (new review posted, sales updated).
  useEffect(() => {
    const before = prev.current;
    prev.current = { value: m.value, sheets };
    if (m.value === before.value) return;
    if (phase !== "live") {
      if (numRef.current && phase === "static") numRef.current.textContent = fmt(m.value);
      return;
    }
    const stop = tween(numRef.current, before.value, m.value, 1100);
    if (m.value > before.value) {
      const added = m.value - before.value;
      const id = requestAnimationFrame(() => {
        announce(`+${fmt(added)} ${m.id === "reviews" ? word(added) : "sold"}`);
        // a whole new sheet, or (when it only tops up the current sheet) the top sheet settling again
        setFresh(sheets > before.sheets ? before.sheets : Math.max(0, sheets - 1));
        setTap((t) => t + 1);
      });
      const done = setTimeout(() => setFresh(null), 1600);
      return () => {
        stop();
        cancelAnimationFrame(id);
        clearTimeout(done);
      };
    }
    return stop;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to the value only
  }, [m.value, sheets]);

  // Slight depth shift that follows the pointer (mouse/trackpad only).
  const raf = useRef(0);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || reducedMotion()) return;
    const el = cardRef.current;
    if (!el || raf.current) return;
    const { clientX, clientY } = e;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--rx", `${(((clientX - r.left) / r.width - 0.5) * 8).toFixed(2)}deg`);
      el.style.setProperty("--ry", `${((0.5 - (clientY - r.top) / r.height) * 5).toFixed(2)}deg`);
    });
  };
  const onLeave = () => {
    cancelAnimationFrame(raf.current);
    raf.current = 0;
    cardRef.current?.style.setProperty("--rx", "0deg");
    cardRef.current?.style.setProperty("--ry", "0deg");
    setHover(null);
  };

  const hidden = phase === "primed";
  const sh = "var(--sh)";
  const topOf = (n: number) => `calc(${sh} * ${n} + 30px)`; // just above sheet n
  const next = sheets * per; // value at which the next sheet starts
  const range = (i: number) => {
    const lo = i * per + 1;
    const hi = Math.min(m.value, (i + 1) * per);
    return lo === hi ? `${m.id === "reviews" ? "Review" : "Unit"} ${fmt(lo)}` : `${fmt(lo)}–${fmt(hi)} ${m.many}`;
  };

  return (
    <div ref={cardRef} className={`ply-card ply-${m.tone} ${phase === "live" ? "ply-live" : ""} px-3 pb-5 pt-5 sm:px-6 sm:pb-7 sm:pt-7`} onPointerMove={onMove} onPointerLeave={onLeave}>
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted sm:text-[11px]">{m.label}</p>
      <p className="mt-1 font-display text-[clamp(2rem,7vw,3.4rem)] leading-none text-ink tabular-nums">
        <span ref={numRef}>{fmt(m.value)}</span>
      </p>
      <div className="mt-1.5 line-clamp-2 min-h-[34px] text-[12px] leading-snug text-muted sm:min-h-[20px] sm:text-[13px]">{m.sub}</div>

      <div className={`ply-track mt-4`} aria-hidden="true">
        <div className="ply-ruler" style={{ height: `calc(${sh} * ${MAX_SHEETS})` }} />
        <div key={tap} className={`ply-stack ${tap ? "ply-tap" : ""}`}>
          <div className="ply-base" />
          {Array.from({ length: sheets }, (_, i) => (
            <div
              key={i}
              className={`ply-sheet ${i === sheets - 1 ? "ply-top" : ""} ${hidden ? "ply-hidden" : ""} ${fresh !== null && i >= fresh ? "ply-fresh" : ""}`}
              style={
                {
                  "--jx": `${JITTER[i % JITTER.length]}px`,
                  transitionDelay: phase === "intro" ? `${i * 70}ms` : undefined,
                  animationDelay: fresh !== null && i >= fresh ? `${(i - fresh) * 90}ms` : undefined,
                } as CSSProperties
              }
              onPointerEnter={() => setHover(i)}
            />
          ))}
          {sheets < MAX_SHEETS && <div className="ply-ghost" style={{ opacity: hidden ? 0 : 1 }} title={`Next sheet at ${fmt(next + 1)}`} />}
        </div>

        {hover !== null && hover < sheets && (
          <span className="ply-tip" style={{ bottom: topOf(hover + 1) }}>
            Sheet {hover + 1}: {range(hover)}
          </span>
        )}
        {pop && (
          <span key={pop.key} className="ply-float" style={{ bottom: topOf(sheets) }} onAnimationEnd={() => setPop(null)}>
            {pop.text}
          </span>
        )}
        {fresh !== null &&
          [-14, -7, 0, 7, 14].map((dx) => (
            <span key={`${tap}${dx}`} className="ply-dust" style={{ left: `calc(50% + ${dx * 3}px + 9px)`, bottom: `calc(${sh} * ${fresh} + 14px)`, "--dx": `${dx}px` } as CSSProperties} />
          ))}
        {sheets === 0 && m.empty && <span className="absolute inset-x-0 bottom-10 text-center text-[12px] text-muted">{m.empty}</span>}
      </div>

      <div className="mt-4 text-center">
        <span className="ply-plate">
          1 sheet = {fmt(per)} {word(per)}
        </span>
      </div>
    </div>
  );
}

function Stars({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-px align-[-2px]" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} width="12" height="12" viewBox="0 0 20 20" className={i <= Math.round(rating) ? "fill-[#b8955a]" : "fill-line"}>
          <path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9z" />
        </svg>
      ))}
    </span>
  );
}

/** Reviews (left) and units sold (right) as two plywood stacks, side by side. */
export function PlyCounters({ reviews, average, units }: { reviews: number; average: number; units: { value: number; label: string; note: string } | null }) {
  const root = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<Phase>("static");
  const [since, setSince] = useState({ reviews: 0, units: 0 });
  const router = useRouter();

  const metrics: Metric[] = [
    {
      id: "reviews",
      label: "Customer Reviews",
      value: reviews,
      one: "review",
      many: "reviews",
      tone: "maple",
      empty: "First review = first sheet",
      sub:
        reviews > 0 ? (
          <span className="inline-flex items-center gap-1.5">
            <Stars rating={average} />
            <span>
              <b className="font-semibold text-ink">{average.toFixed(1)}</b> / 5
            </span>
          </span>
        ) : (
          "No reviews yet"
        ),
    },
  ];
  if (units)
    metrics.push({ id: "units", label: units.label || "Units Sold", value: units.value, one: "unit", many: "units", tone: "walnut", sub: units.note || "Shop and website together" });

  const max = Math.max(...metrics.map((m) => m.value));
  const laid = metrics.map((m) => layout(m.value, max));

  // Intro: prepare off-screen, play once when the section comes into view.
  useEffect(() => {
    const el = root.current;
    if (!el || reducedMotion() || !("IntersectionObserver" in window)) return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight && r.bottom > 0) return; // already on screen: skip the intro
    const prime = requestAnimationFrame(() => setPhase("primed"));
    let done: ReturnType<typeof setTimeout>;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setPhase("intro");
        done = setTimeout(() => setPhase("live"), 900 + MAX_SHEETS * 70 + 200);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => {
      cancelAnimationFrame(prime);
      io.disconnect();
      clearTimeout(done);
    };
  }, []);

  // With no intro (reduced motion, or already on screen), go straight to live.
  useEffect(() => {
    if (phase !== "static") return;
    const id = setTimeout(() => setPhase((p) => (p === "static" ? "live" : p)), 1200);
    return () => clearTimeout(id);
  }, [phase]);

  // Remember what this visitor last saw, to show real growth on their next visit.
  // Compared once per page load; later changes are announced by the stacks themselves.
  const compared = useRef(false);
  useEffect(() => {
    if (phase !== "live") return;
    const now = { reviews, units: units?.value ?? 0 };
    try {
      const seen = JSON.parse(localStorage.getItem(SEEN_KEY) || "null") as typeof now | null;
      if (seen && !compared.current) {
        const d = { reviews: Math.max(0, now.reviews - (seen.reviews || 0)), units: Math.max(0, now.units - (seen.units || 0)) };
        if (d.reviews || d.units) requestAnimationFrame(() => setSince(d));
      }
      compared.current = true;
      localStorage.setItem(SEEN_KEY, JSON.stringify(now));
    } catch {
      /* storage blocked: nothing to compare */
    }
  }, [phase, reviews, units?.value]);

  // No live feed: when someone comes back to the tab after a while, quietly fetch fresh numbers.
  useEffect(() => {
    let last = Date.now();
    const onVis = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      const r = root.current?.getBoundingClientRect();
      if (!r || r.bottom < -400 || r.top > window.innerHeight + 400) return;
      last = Date.now();
      router.refresh();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [router]);

  const u = units?.value ?? 0;
  const ratio = reviews > 0 && u > reviews ? u / reviews : 0;

  return (
    <div ref={root}>
      <div className={`grid gap-3 sm:gap-5 ${metrics.length > 1 ? "grid-cols-2" : "max-w-sm grid-cols-1"}`}>
        {metrics.map((m, i) => (
          <Stack key={m.id} m={m} sheets={laid[i].sheets} per={laid[i].per} phase={phase} sinceLast={since[m.id]} />
        ))}
      </div>

      {ratio >= 1.5 && (
        <div className="mx-auto mt-6 max-w-md text-center">
          <p className="text-[13px] text-muted">
            Units sold is <b className="font-semibold text-ink">{ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}×</b> reviews — and both keep growing.
          </p>
          <div className={`ply-ratioBar mt-2.5`} role="img" aria-label={`${fmt(reviews)} reviews compared with ${fmt(u)} units sold`}>
            <span style={{ width: `${(reviews / u) * 100}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-muted">
            <span>{fmt(reviews)} reviews</span>
            <span>{fmt(u)} units</span>
          </div>
        </div>
      )}
    </div>
  );
}
