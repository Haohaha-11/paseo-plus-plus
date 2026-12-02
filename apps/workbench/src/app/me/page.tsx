import { readCollection } from "@/lib/store";
import type { MeStore } from "@/lib/types";
import { MeClient } from "@/components/MeClient";

export const dynamic = "force-dynamic";

export default async function MePage() {
  const me = await readCollection<MeStore>("me");
  return <MeClient initialMe={me} />;
}
