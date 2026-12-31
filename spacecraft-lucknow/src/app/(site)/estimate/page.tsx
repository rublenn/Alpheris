import type { Metadata } from "next";
import { Suspense } from "react";
import { PageIntro } from "@/components/shop/bits";
import { Calculator } from "@/components/estimate/Calculator";
import { submitEstimate } from "@/actions/estimate";
import { publicCatalog } from "@/lib/estimate";
import { getEstimateConfig } from "@/lib/estimate-server";
import { layoutReaderOn } from "@/lib/layout-reader";

export const metadata: Metadata = {
  title: "Interior cost calculator",
  description: "Get an approximate cost for a wardrobe, modular kitchen, wall panelling, doors, bed, study, TV unit or mandir in Lucknow.",
};

export default function EstimatePage() {
  return (
    <>
      <PageIntro crumbs={[{ label: "Get estimate" }]} eyebrow="Interior cost calculator" title={<>What will my interior <em>cost?</em></>}>
        Wardrobes, modular kitchens, wall panelling, doors, beds, study and TV units, mandirs and more. Add the items and sizes, or upload your layout, and
        get a detailed estimate in a minute.
      </PageIntro>
      <section className="shell py-12 lg:py-16">
        <Suspense fallback={<p className="text-[14px] text-muted">Loading the calculator…</p>}>
          <Form />
        </Suspense>
      </section>
    </>
  );
}

async function Form() {
  const cfg = await getEstimateConfig();
  return <Calculator catalog={publicCatalog(cfg)} layoutReader={layoutReaderOn()} submit={submitEstimate} />;
}
