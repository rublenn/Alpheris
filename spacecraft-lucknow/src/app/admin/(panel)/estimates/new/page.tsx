import { requireAdmin } from "@/lib/admin-auth";
import { adminSubmitEstimate } from "@/actions/estimate";
import { publicCatalog } from "@/lib/estimate";
import { getEstimateConfig } from "@/lib/estimate-server";
import { layoutReaderOn } from "@/lib/layout-reader";
import { AdminHeader } from "@/components/admin/ui";
import { Calculator } from "@/components/estimate/Calculator";

export const metadata = { title: "New estimate" };

export default async function NewEstimate() {
  await requireAdmin();
  const cfg = await getEstimateConfig();
  return (
    <>
      <AdminHeader title="New estimate" back={{ href: "/admin/estimates", label: "Estimates" }} />
      <p className="mb-6 max-w-2xl text-[14px] text-muted">Same calculator the customers use. After saving you see the full breakup (material, hardware, carpenter, margin).</p>
      <Calculator catalog={publicCatalog(cfg)} layoutReader={layoutReaderOn()} submit={adminSubmitEstimate} admin />
    </>
  );
}
