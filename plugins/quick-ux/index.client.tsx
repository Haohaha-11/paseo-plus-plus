import { defineTranslations, type PluginClientContext } from "@getpaseo/plugin/client";
import { copyTextToClipboard, installQuickUxDomEnhancements, showWebToast } from "./client/web";

const messages = defineTranslations({
  resources: {
    en: {
      copyWorkspaceIdTitle: "Copy workspace ID",
      wsidDescription: "Copy the current workspace ID to clipboard",
      copiedToast: "Copied workspace ID: {{id}}",
      copyFailedToast: "Failed to copy workspace ID: {{id}}",
    },
    "zh-CN": {
      copyWorkspaceIdTitle: "复制 Workspace ID",
      wsidDescription: "复制当前工作区的 Workspace ID 到剪贴板",
      copiedToast: "已复制 Workspace ID: {{id}}",
      copyFailedToast: "复制失败: {{id}}",
    },
  },
});

export default function contribute(client: PluginClientContext) {
  const cleanups: Array<() => void> = [];

  cleanups.push(installQuickUxDomEnhancements(client.i18n.locale));

  const copyWorkspaceId = async (workspaceId: string) => {
    const ok = await copyTextToClipboard(workspaceId);
    const toast = client.i18n.t(messages, ok ? "copiedToast" : "copyFailedToast", {
      id: workspaceId,
    });
    showWebToast(toast);
  };

  cleanups.push(
    client.addCommandCenterItem({
      id: "copy-workspace-id",
      title: messages.message("copyWorkspaceIdTitle"),
      icon: "Copy",
      context: "workspace",
      keywords: ["workspace", "id", "copy", "wsid", "复制", "工作区"],
      async onSelect({ workspace }) {
        await copyWorkspaceId(workspace.id);
      },
    }),
  );

  cleanups.push(
    client.addCommandCenterItem({
      id: "copy-workspace-id-agent",
      title: messages.message("copyWorkspaceIdTitle"),
      icon: "Copy",
      context: "agent",
      keywords: ["workspace", "id", "copy", "wsid", "复制", "工作区"],
      async onSelect({ workspace }) {
        await copyWorkspaceId(workspace.id);
      },
    }),
  );

  cleanups.push(
    client.addSlashCommand({
      name: "wsid",
      description: messages.message("wsidDescription"),
      argumentHint: "",
      context: "workspace",
      async onSubmit({ workspace }) {
        await copyWorkspaceId(workspace.id);
      },
    }),
  );

  return () => {
    for (const cleanup of cleanups.splice(0).reverse()) {
      cleanup();
    }
  };
}
