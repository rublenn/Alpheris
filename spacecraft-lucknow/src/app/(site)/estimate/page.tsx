import type { Metadata } from "next";
import { PageIntro } from "@/components/shop/bits";
import { Calculator } from "@/components/estimate/Calculator";
import { startEstimate } from "@/actions/estimate";

export const metadata: Metadata = {
  title: "Interior cost calculator",
  description: "Get an approximate cost for a wardrobe, modular kitchen, wall panelling, doors, bed, study, TV unit or mandir in Lucknow.",
};

export default function EstimatePage() {
  return (
    <>
      <PageIntro crumbs={[{ label: "Get estimate" }]} eyebrow="Interior cost calculator" title={<>What will my interior <em>cost?</em></>}>
        Wardrobes, modular kitchens, wall panelling, doors, beds, study and TV units, mandirs and more. Enter the sizes or upload your layout and get an
        approximate estimate in a minute.
      </PageIntro>
      <section className="shell py-12 lg:py-16">
        <Calculator start={startEstimate} />
      </section>
    </>
  );
}
