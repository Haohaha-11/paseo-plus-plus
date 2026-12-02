import { readCollection } from "@/lib/store";
import type { DistillStore } from "@/lib/types";
import { DistillClient } from "@/components/DistillClient";

export const dynamic = "force-dynamic";

export default async function DistillPage() {
  const distill = await readCollection<DistillStore>("distill");
  return <DistillClient initialDistill={distill} />;
}
