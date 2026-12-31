import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState, PageIntro } from "@/components/shop/bits";
import { EstimateSheet } from "@/components/estimate/EstimateSheet";
import { PrintButton } from "@/components/estimate/PrintButton";
import { layoutUrl, readEstimate } from "@/lib/estimate-server";

export const metadata: Metadata = { title: "Your interior estimate", robots: { index: false } };

export default function EstimateView({ params, searchParams }: PageProps<"/estimate/[ref]">) {
  return (
    <Suspense fallback={<PageIntro title="Loading your estimate…" />}>
      <Content params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ params, searchParams }: Pick<PageProps<"/estimate/[ref]">, "params" | "searchParams">) {
  const { ref } = await params;
  const t = (await searchParams).t;
  const e = await readEstimate(ref);
  if (!e || typeof t !== "string" || t !== e.token) {
    return (
      <>
        <PageIntro title="Estimate not found" />
        <section className="shell py-12">
          <EmptyState title="We could not open this estimate.">
            The link may be incomplete. <Link href="/estimate" className="text-accent-deep underline">Make a new estimate</Link>.
          </EmptyState>
        </section>
      </>
    );
  }
  return (
    <>
      <div className="print:hidden">
        <PageIntro eyebrow="Your estimate" title={<>Here is your <em>estimate.</em></>}>
          Thank you, {e.customer.name.split(" ")[0]}. Save this page or download it as a PDF. Our team will call you to plan the site visit.
        </PageIntro>
      </div>
      <section className="shell py-10 print:p-0">
        <div className="mb-5 flex justify-end print:hidden">
          <PrintButton />
        </div>
        <EstimateSheet e={e} view="customer" layoutHref={await layoutUrl(e.layoutPath)} />
      </section>
    </>
  );
}
