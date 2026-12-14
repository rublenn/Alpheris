import type { Metadata } from "next";
import { getCatalogues } from "@/lib/shop";
import { catalogueDownloadHref as downloadHref, whatsappLink } from "@/lib/site";
import { EmptyState, PageIntro } from "@/components/shop/bits";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = {
  title: "Catalogue",
  description: "Download Space Craft product catalogues: laminates, wall panels, louvers, plywood and more.",
};

export default async function CataloguePage() {
  const catalogues = await getCatalogues();

  return (
    <>
      <PageIntro crumbs={[{ label: "Catalogue" }]} eyebrow="Catalogue" title={<>Browse at <em>your own pace.</em></>}>
        Download our catalogues as PDF, then visit the store or message us on WhatsApp with the designs you like.
      </PageIntro>

      <section className="shell py-16 lg:py-24">
        {catalogues.length ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {catalogues.map((c) => (
              <li key={c.id} className="panel flex flex-col overflow-hidden">
                <div className="relative aspect-[4/3] overflow-hidden bg-beige">
                  {c.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.coverUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center">
                      <span className="metal-text font-display text-[3rem] italic">PDF</span>
                    </div>
                  )}
                </div>
                <div className="flex flex-1 flex-col p-5">
                  <h2 className="display text-[1.6rem] leading-tight">{c.title}</h2>
                  {c.description && <p className="mt-2 text-[14px] leading-relaxed text-muted">{c.description}</p>}
                  <p className="mt-2 text-[12px] text-muted">PDF{c.fileSize ? ` · ${(c.fileSize / 1048576).toFixed(1)} MB` : ""}</p>
                  <div className="mt-auto flex flex-wrap gap-3 pt-5">
                    <a
                      href={downloadHref(c.fileUrl, c.title)}
                      className="btn-graphite inline-flex h-12 flex-1 items-center justify-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-white hover:opacity-90"
                    >
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
                        <path d="M7 1v8M3.5 5.5 7 9l3.5-3.5M1.5 12.5h11" stroke="currentColor" strokeWidth="1.4" />
                      </svg>
                      Download
                    </a>
                    <a
                      href={c.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-12 items-center justify-center border border-accent bg-white px-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-ink hover:border-ink"
                    >
                      View
                    </a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Catalogues coming soon">
            Our catalogues are being added. Until then, message us on WhatsApp and we will send you the designs.
            <div className="mt-6 flex justify-center">
              <Button href={whatsappLink("Hello Space Craft, please send me your catalogue.")} external>
                Ask on WhatsApp
              </Button>
            </div>
          </EmptyState>
        )}
      </section>
    </>
  );
}
