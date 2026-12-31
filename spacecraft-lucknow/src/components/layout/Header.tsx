"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import { navLinks, site } from "@/lib/site";
import type { NavMenu } from "@/lib/shop";
import { Logo } from "./Logo";
import { useCart } from "@/components/shop/CartProvider";

const ease = [0.22, 1, 0.36, 1] as const;

type NavItem = (typeof navLinks)[number];
type MenuEntry = { href: string; label: string; pdf?: boolean };

/** The dropdown entries for a header item, built from the database (categories, services…). */
function menuEntries(link: NavItem, menu: NavMenu): { entries: MenuEntry[]; all: string } | null {
  if (!("menu" in link)) return null;
  switch (link.menu) {
    case "categories":
      return { entries: menu.categories.map((c) => ({ href: `/categories/${c.slug}`, label: c.name })), all: "All products" };
    case "services":
      return { entries: menu.services.map((s) => ({ href: `/services#${s.slug}`, label: s.name })), all: "All services" };
    case "brands":
      return { entries: menu.brands.map((b) => ({ href: `/brands/${b.slug}`, label: b.name })), all: "All brands" };
    case "catalogues":
      return {
        entries: menu.catalogues.map((c) => ({ href: c.fileUrl, label: c.title, pdf: true })),
        all: "All catalogues",
      };
  }
}

/** "Opens in a new tab" mark for catalogue PDFs, which open in the browser's PDF viewer. */
function ViewIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 14 14" fill="none" aria-hidden="true" className="shrink-0">
      <path d="M8 1.5h4.5V6M12.5 1.5 6 8M10.5 8.5v4h-9v-9h4" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

export function Header({ menu }: { menu: NavMenu }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const { count } = useCart();
  const [bump, setBump] = useState(0);

  // Pop the cart icon when something is added, and bring the header back into view.
  useEffect(() => {
    const onAdded = () => {
      setHidden(false);
      setBump((n) => n + 1);
    };
    window.addEventListener("plymall:cart-added", onAdded);
    return () => window.removeEventListener("plymall:cart-added", onAdded);
  }, []);

  // Frosted background after a little scrolling; tuck away while scrolling down.
  useMotionValueEvent(scrollY, "change", (y) => {
    const previous = scrollY.getPrevious() ?? 0;
    setScrolled(y > 24);
    setHidden(y > 500 && y > previous);
  });

  // Stop the page scrolling behind the open mobile menu; Escape closes it.
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <motion.header
        animate={{ y: hidden && !open ? "-100%" : 0 }}
        transition={{ duration: 0.5, ease }}
        className={`fixed inset-x-0 top-0 z-50 border-b transition-colors duration-500 ${
          scrolled && !open ? "border-line/80 bg-ivory/80 shadow-[0_10px_30px_-24px_rgba(7,7,8,0.35)] backdrop-blur-md backdrop-saturate-150" : "border-transparent"
        }`}
      >
        <div className="shell flex h-[72px] items-center justify-between">
          <Logo onClick={() => setOpen(false)} />

          <nav aria-label="Main" className="hidden items-center gap-5 xl:flex 2xl:gap-8">
            {navLinks.map((link) => {
              const dd = menuEntries(link, menu);
              return (
                <div key={link.href} className="group/nav relative">
                  <Link
                    href={link.href}
                    aria-haspopup={dd ? "true" : undefined}
                    className="group relative flex items-center gap-1.5 py-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-ink/75 transition-colors hover:text-ink"
                  >
                    {link.label}
                    {dd && (
                      <svg width="9" height="6" viewBox="0 0 9 6" fill="none" aria-hidden="true" className="transition-transform duration-300 group-hover/nav:rotate-180">
                        <path d="m1 1 3.5 3.5L8 1" stroke="currentColor" strokeWidth="1.3" />
                      </svg>
                    )}
                    <span className="absolute inset-x-0 bottom-0 h-px origin-right scale-x-0 bg-accent transition-transform duration-500 ease-luxe group-hover:origin-left group-hover:scale-x-100" />
                  </Link>
                  {dd && (
                    // Opens on hover (or keyboard focus) and closes as soon as the pointer leaves.
                    // It drops in softly: fades in while sliding down a little.
                    <div className="invisible absolute left-1/2 top-full z-50 -translate-x-1/2 pt-3 opacity-0 transition-[opacity,visibility] delay-75 duration-300 ease-out group-hover/nav:visible group-hover/nav:opacity-100 group-hover/nav:delay-0 group-has-[:focus-visible]/nav:visible group-has-[:focus-visible]/nav:opacity-100">
                      <div className="panel min-w-[240px] origin-top -translate-y-2 scale-y-[0.97] bg-white py-2 shadow-[0_24px_50px_-24px_rgba(7,7,8,0.45)] transition-transform duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/nav:translate-y-0 group-hover/nav:scale-y-100 group-has-[:focus-visible]/nav:translate-y-0 group-has-[:focus-visible]/nav:scale-y-100">
                        {dd.entries.length ? (
                          <ul className="max-h-[60vh] overflow-y-auto">
                            {dd.entries.map((e) => (
                              <li key={e.href}>
                                {e.pdf ? (
                                  <a href={e.href} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-4 px-5 py-2.5 text-[14px] text-ink/80 hover:bg-beige hover:text-ink">
                                    {e.label}
                                    <ViewIcon />
                                  </a>
                                ) : (
                                  <Link href={e.href} className="block px-5 py-2.5 text-[14px] text-ink/80 hover:bg-beige hover:text-ink">
                                    {e.label}
                                  </Link>
                                )}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="px-5 py-2.5 text-[13px] text-muted">Coming soon</p>
                        )}
                        <Link
                          href={link.href}
                          className="mt-1 flex items-center gap-2 border-t border-line px-5 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:text-accent-deep"
                        >
                          {dd.all} →
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-4">
            <Link
              href="/cart"
              aria-label={count ? `Shopping cart, ${count} items` : "Shopping cart"}
              className="relative flex h-11 w-11 items-center justify-center text-ink transition-colors hover:text-accent-deep"
            >
              {count > 0 && (
                <motion.span
                  key={bump}
                  initial={bump ? { scale: 1.8 } : false}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 14 }}
                  className="absolute right-0.5 top-0.5 z-10 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-ink px-1 text-[10px] font-bold text-white"
                >
                  {count > 99 ? "99+" : count}
                </motion.span>
              )}
              <motion.svg
                key={`cart-${bump}`}
                animate={bump ? { rotate: [0, -14, 10, -6, 0] } : undefined}
                transition={{ duration: 0.6 }}
                width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                <path d="M3 6h14l-1.2 11H4.2L3 6Z" stroke="currentColor" strokeWidth="1.3" />
                <path d="M7 8V5a3 3 0 0 1 6 0v3" stroke="currentColor" strokeWidth="1.3" />
              </motion.svg>
            </Link>
            <a
              href={site.phoneHref}
              className="hidden h-11 items-center border border-ink/20 px-5 text-[12px] font-semibold uppercase tracking-[0.16em] text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-white md:flex"
            >
              Call<span className="xl:hidden 2xl:inline"> {site.phoneDisplay}</span>
            </a>
            <button
              type="button"
              onClick={() => setOpen((v) => !v)}
              aria-expanded={open}
              aria-controls="mobile-menu"
              aria-label={open ? "Close menu" : "Open menu"}
              className="relative flex h-11 w-11 items-center justify-center xl:hidden"
            >
              <span
                className={`absolute h-px w-6 bg-ink transition-transform duration-500 ease-luxe ${open ? "rotate-45" : "-translate-y-[5px]"}`}
              />
              <span
                className={`absolute h-px w-6 bg-ink transition-transform duration-500 ease-luxe ${open ? "-rotate-45" : "translate-y-[5px]"}`}
              />
            </button>
          </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {open && (
          <motion.div
            id="mobile-menu"
           
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: 0.7, ease }}
            className="blueprint fixed inset-0 z-40 flex flex-col overflow-y-auto bg-ivory pt-[72px] xl:hidden"
          >
            <nav aria-label="Mobile" className="shell flex flex-1 flex-col justify-center py-8">
              {navLinks.map((link, i) => {
                const dd = menuEntries(link, menu);
                const isOpen = expanded === link.href;
                return (
                  <motion.div
                    key={link.href}
                    initial={{ opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.6, delay: 0.15 + i * 0.05, ease }}
                    className="border-b border-line"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <Link
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className="flex flex-1 items-baseline gap-4 py-4 font-display text-[clamp(1.9rem,7vw,3rem)] text-ink"
                      >
                        {link.label}
                      </Link>
                      {dd && (
                        <button
                          type="button"
                          onClick={() => setExpanded(isOpen ? null : link.href)}
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? "Hide" : "Show"} ${link.label}`}
                          className="flex h-11 w-11 items-center justify-center text-ink"
                        >
                          <span className="relative block h-4 w-4">
                            <span className="absolute left-0 top-1/2 h-px w-4 bg-current" />
                            <span className={`absolute left-1/2 top-0 h-4 w-px bg-current transition-transform duration-300 ${isOpen ? "scale-y-0" : ""}`} />
                          </span>
                        </button>
                      )}
                    </div>
                    {dd && isOpen && (
                      <ul className="pb-4 pl-9">
                        {dd.entries.map((e) => (
                          <li key={e.href}>
                            {e.pdf ? (
                              <a href={e.href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className="flex items-center gap-3 py-2 text-[16px] text-ink/80">
                                <ViewIcon />
                                {e.label}
                              </a>
                            ) : (
                              <Link href={e.href} onClick={() => setOpen(false)} className="block py-2 text-[16px] text-ink/80">
                                {e.label}
                              </Link>
                            )}
                          </li>
                        ))}
                        {!dd.entries.length && <li className="py-2 text-[14px] text-muted">Coming soon</li>}
                      </ul>
                    )}
                  </motion.div>
                );
              })}
            </nav>
            <div className="shell flex flex-wrap items-center justify-between gap-3 pb-8 text-[13px] text-muted">
              <a href={site.phoneHref} className="font-semibold text-ink">
                {site.phoneDisplay}
              </a>
              <span>
                {site.days} · {site.hours}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
