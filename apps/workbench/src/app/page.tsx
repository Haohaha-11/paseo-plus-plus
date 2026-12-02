import { readAllWorkbenchData, readCollection } from "@/lib/store";
import type { FeishuDiaryStore } from "@/lib/types";
import { CommandCenterClient } from "@/components/CommandCenterClient";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const [{ workspace, diary, knowledge, distill, projects, social, me, finance }, feishuDiary] =
    await Promise.all([readAllWorkbenchData(), readCollection<FeishuDiaryStore>("feishuDiary")]);

  return (
    <CommandCenterClient
      initialWorkspace={workspace}
      initialDiary={diary}
      initialKnowledge={knowledge}
      initialDistill={distill}
      initialProjects={projects}
      initialSocial={social}
      initialMe={me}
      initialFinance={finance}
      initialFeishuDiary={feishuDiary}
    />
  );
}
