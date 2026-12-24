"use client";

import Link from "next/link";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { formatINR } from "@/lib/money";
import { useCart } from "./CartProvider";

export type AddedInfo = {
  /** Changes on every add, so adding the same item again re-shows the card. */
  key: number;
  name: string;
  option: string | null;
  quantity: number;
  imageUrl: string | null;
  unitPaise: number | null;
};

/**
 * Confirmation card shown after "Add to cart": slides up from the bottom on
 * phones, appears top-right on larger screens. Hides itself after a few
 * seconds, on Escape, or on "Continue shopping". Pass a stable onClose.
 */
export function AddedToCart({ info, onClose }: { info: AddedInfo | null; onClose: () => void }) {
  const { count } = useCart();

  useEffect(() => {
    if (!info) return;
    const t = window.setTimeout(() => onClose(), 6000);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [info, onClose]);

  // Nothing is shown until the first add, so the server and first paint match.
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {info && (
        <motion.div
          key={info.key}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-3 bottom-3 z-[90] sm:inset-x-auto sm:bottom-auto sm:right-6 sm:top-24 sm:w-[380px]"
        >
          <div className="panel overflow-hidden bg-white shadow-[0_24px_60px_-20px_rgba(7,7,8,0.45)]">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.2em] text-ink">
                <motion.span
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.15, type: "spring", stiffness: 500, damping: 18 }}
                  className="flex h-6 w-6 items-center justify-center rounded-full bg-ink text-white"
                >
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path d="M2 6.2 4.8 9 10 3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </motion.span>
                Added to cart
              </p>
              <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 flex h-9 w-9 items-center justify-center text-muted hover:text-ink">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                  <path d="M1 1l12 12M13 1 1 13" stroke="currentColor" strokeWidth="1.4" />
                </svg>
              </button>
            </div>

            <div className="flex gap-4 px-4 py-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden bg-beige">
                {info.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={info.imageUrl} alt="" width={160} height={160} className="h-full w-full object-cover" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{info.name}</p>
                {info.option && <p className="mt-1 truncate text-[12px] text-muted">{info.option}</p>}
                <p className="mt-2 text-[13px] text-ink">
                  Qty {info.quantity}
                  {info.unitPaise != null && <span className="text-muted"> · {formatINR(info.unitPaise * info.quantity)}</span>}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 px-4 pb-4">
              <button
                type="button"
                onClick={onClose}
                className="h-12 border border-accent bg-white text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:border-ink"
              >
                Continue shopping
              </button>
              <Link
                href="/cart"
                onClick={onClose}
                className="btn-graphite flex h-12 items-center justify-center text-[11px] font-semibold uppercase tracking-[0.18em] text-white hover:opacity-90"
              >
                View cart ({count > 99 ? "99+" : count})
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
