import { readCollection } from "@/lib/store";
import type { IntegrationConfig } from "@/lib/types";
import { SettingsClient } from "@/components/SettingsClient";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const workspace = await readCollection<IntegrationConfig>("workspace");
  return <SettingsClient initialWorkspace={workspace} />;
}
