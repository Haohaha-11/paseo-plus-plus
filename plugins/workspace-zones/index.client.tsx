import type { PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import type { ZoneId } from "./shared/zones";
import { messages } from "./client/i18n";
import {
  applyWorkspaceZoneMutation,
  parseZoneArgument,
  triggerCreateZoneModal,
} from "./client/move-workspace";
import { WorkspaceZonesSidebar } from "./client/workspace-zones-view";

async function runMoveCommand(
  paseo: PluginClientContext["paseo"],
  workspace: PluginWorkspaceSnapshot,
  targetZone: ZoneId | "auto",
): Promise<void> {
  await applyWorkspaceZoneMutation({
    paseo,
    workspaceRef: workspace.ref,
    currentPinned: Boolean(workspace.pinnedAt),
    currentLabels: workspace.labels,
    targetZone,
  });
}

export default function contribute(client: PluginClientContext) {
  const cleanups: Array<() => void> = [];

  cleanups.push(
    client.addSidebarView({
      id: "zones",
      title: messages.message("sidebarViewTitle"),
      description: messages.message("sidebarViewDescription"),
      Component: WorkspaceZonesSidebar,
    }),
  );

  cleanups.push(
    client.addCommandCenterItem({
      id: "create-custom-zone",
      title: messages.message("cmdNewZone"),
      icon: "FolderPlus",
      context: "global",
      keywords: ["zone", "new", "create", "custom", "folder", "分区", "新建", "自定义"],
      onSelect() {
        triggerCreateZoneModal();
      },
    }),
  );

  const commandSpecs: Array<{
    id: string;
    titleKey: "cmdPin" | "cmdReviewLater" | "cmdKeepGoing" | "cmdAuto";
    icon: string;
    target: ZoneId | "auto";
    keywords: readonly string[];
  }> = [
    {
      id: "move-to-pinned",
      titleKey: "cmdPin",
      icon: "Pin",
      target: "pinned",
      keywords: ["pin", "pinned", "zone", "置顶", "置顶区"],
    },
    {
      id: "move-to-review-later",
      titleKey: "cmdReviewLater",
      icon: "Bookmark",
      target: "review_later",
      keywords: ["review", "later", "zone", "待会", "待会仔细看"],
    },
    {
      id: "move-to-keep-going",
      titleKey: "cmdKeepGoing",
      icon: "Play",
      target: "keep_going",
      keywords: ["continue", "keep", "push", "zone", "继续", "继续推进"],
    },
    {
      id: "restore-auto-zone",
      titleKey: "cmdAuto",
      icon: "Undo2",
      target: "auto",
      keywords: ["auto", "reset", "status", "zone", "默认", "恢复"],
    },
  ];

  for (const spec of commandSpecs) {
    cleanups.push(
      client.addCommandCenterItem({
        id: spec.id,
        title: messages.message(spec.titleKey),
        icon: spec.icon,
        context: "workspace",
        keywords: spec.keywords,
        async onSelect({ paseo, workspace }) {
          await runMoveCommand(paseo, workspace, spec.target);
        },
      }),
    );

    cleanups.push(
      client.addCommandCenterItem({
        id: `${spec.id}-agent`,
        title: messages.message(spec.titleKey),
        icon: spec.icon,
        context: "agent",
        keywords: spec.keywords,
        async onSelect({ paseo, workspace }) {
          await runMoveCommand(paseo, workspace, spec.target);
        },
      }),
    );
  }

  cleanups.push(
    client.addSlashCommand({
      name: "zone",
      description: messages.message("slashZoneDescription"),
      argumentHint: messages.message("slashZoneHint"),
      context: "workspace",
      async onSubmit({ args, paseo, workspace }) {
        const parsed = parseZoneArgument(args);
        if (!parsed) {
          throw new Error(client.i18n.t(messages, "slashZoneUsage"));
        }
        await runMoveCommand(paseo, workspace, parsed);
      },
    }),
  );

  return () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      cleanup();
    }
  };
}
