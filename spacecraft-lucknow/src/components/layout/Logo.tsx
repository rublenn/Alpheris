import Link from "next/link";
import { site } from "@/lib/site";

/** Space Craft house mark (gold on black) beside the text wordmark. */
export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <Link href="/" onClick={onClick} aria-label={`${site.storeLine}, home`} className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/spacecraft-mark.svg" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-[9px] shadow-[0_2px_8px_-2px_rgba(7,7,8,0.35)]" />
      <span className="leading-none">
        <span className="block text-[15px] font-bold uppercase tracking-[0.3em] text-ink">Space Craft</span>
        <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.42em] text-muted">
          {site.storeName} · {site.city}
        </span>
      </span>
    </Link>
  );
}
