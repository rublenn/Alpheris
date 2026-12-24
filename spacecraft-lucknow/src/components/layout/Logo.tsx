import Link from "next/link";
import { site } from "@/lib/site";

/** PlyMall house mark (gold on black) beside the text wordmark. */
export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} aria-label={`${site.storeLine}, home`} className="group flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/brand/plymall-mark.webp"
        alt=""
        width={44}
        height={44}
        className="h-11 w-11 shrink-0 rounded-[10px] shadow-[0_6px_16px_-6px_rgba(7,7,8,0.55)] ring-1 ring-[#c9a46a]/35 transition-transform duration-500 ease-luxe group-hover:scale-[1.04]"
      />
      <span className="leading-none">
        <span className="gold-text block text-[19px] font-bold tracking-[0.02em]">{site.storeName}</span>
        <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.42em] text-muted">
          {site.city} · Interiors
        </span>
      </span>
    </Link>
  );
}
