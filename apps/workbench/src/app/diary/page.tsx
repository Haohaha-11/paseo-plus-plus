import { readCollection } from "@/lib/store";
import type { DiaryEntry, FeishuDiaryStore, IntegrationConfig } from "@/lib/types";
import { DiaryClient } from "@/components/DiaryClient";

export const dynamic = "force-dynamic";

export default async function DiaryPage() {
  const [workspace, diary, feishuDiary] = await Promise.all([
    readCollection<IntegrationConfig>("workspace"),
    readCollection<DiaryEntry[]>("diary"),
    readCollection<FeishuDiaryStore>("feishuDiary"),
  ]);
  return <DiaryClient feishu={workspace.feishu} initialDiary={diary} feishuDiary={feishuDiary} />;
}
