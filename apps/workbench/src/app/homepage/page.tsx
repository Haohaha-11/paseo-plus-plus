import { readCollection } from "@/lib/store";
import type { IntegrationConfig } from "@/lib/types";
import { HomepageClient } from "@/components/HomepageClient";

export const dynamic = "force-dynamic";

export default async function HomepageManagePage() {
  const workspace = await readCollection<IntegrationConfig>("workspace");
  return <HomepageClient initialWorkspace={workspace} />;
}
