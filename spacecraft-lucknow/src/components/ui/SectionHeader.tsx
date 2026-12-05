import type { ReactNode } from "react";
import { Reveal, RevealHeading } from "./Reveal";

/** Numbered section title (large) + short line under it (smaller) + optional intro, shared by all sections. */
export function SectionHeader({
  index,
  eyebrow,
  title,
  children,
}: {
  index: string;
  eyebrow: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
      <div className="lg:col-span-8">
        <Reveal>
          <h2 className="flex items-center gap-3 font-display text-[clamp(2rem,5.6vw,3.6rem)] font-normal leading-[1.02] tracking-[-0.01em] text-ink sm:gap-5">
            <span className="metal-text italic">{index}</span>
            <span className="metal-line h-px w-8 shrink-0 sm:w-12" />
            <span>{eyebrow}</span>
          </h2>
        </Reveal>
        <RevealHeading as="p" text={title} className="mt-3 font-display text-[clamp(1.3rem,2.6vw,1.9rem)] leading-tight text-muted" />
      </div>
      {children && (
        <Reveal delay={0.15} className="lg:col-span-4">
          <div className="max-w-md text-[15px] leading-relaxed text-muted">{children}</div>
        </Reveal>
      )}
    </div>
  );
}
