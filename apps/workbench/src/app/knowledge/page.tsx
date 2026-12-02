import { readCollection } from "@/lib/store";
import type { IntegrationConfig, KnowledgeItem } from "@/lib/types";
import { KnowledgeClient } from "@/components/KnowledgeClient";

export const dynamic = "force-dynamic";

export default async function KnowledgePage() {
  const [workspace, knowledge] = await Promise.all([
    readCollection<IntegrationConfig>("workspace"),
    readCollection<KnowledgeItem[]>("knowledge"),
  ]);
  return <KnowledgeClient feishu={workspace.feishu} initialKnowledge={knowledge} />;
}
