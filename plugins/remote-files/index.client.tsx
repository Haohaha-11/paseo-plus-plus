import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ExplorerPanel } from "./client/Explorer";
import { isAbsoluteLike, isInside, parsePathTarget } from "./client/paths";
import {
  bindClient,
  getHostInfo,
  openExplorer,
  openInViewer,
  refreshHostInfo,
} from "./client/runtime";
import { SettingsScreen } from "./client/SettingsScreen";
import { ViewerPanel } from "./client/Viewer";
import { clientPlatform, installChatPathInterceptor, type ChatPathClick } from "./client/web";

export default function contribute(client: PluginClientContext) {
  bindClient(client);

  /** Workspace ID → directory on this host, for "is this path inside the workspace?". */
  const workspaceDirs = new Map<string, string>();
  async function loadWorkspaces() {
    try {
      const result = (await client.paseo.workspaces.list()) as unknown as {
        entries?: { id?: string; workspaceDirectory?: string; projectRootPath?: string }[];
      };
      for (const entry of result.entries ?? []) {
        const dir = entry.workspaceDirectory || entry.projectRootPath;
        if (entry.id && dir) workspaceDirs.set(entry.id, dir);
      }
    } catch (err) {
      console.warn("[remote-files] workspace list failed", err);
    }
  }

  void refreshHostInfo();
  void loadWorkspaces();
  const timer = setInterval(() => {
    void refreshHostInfo();
    void loadWorkspaces();
  }, 60_000);

  function expandHome(p: string, home: string) {
    if (p === "~") return home;
    return p.startsWith("~/") ? `${home.replace(/\/+$/, "")}${p.slice(1)}` : p;
  }

  function takeOver(click: ChatPathClick): boolean {
    const info = getHostInfo();
    // Every host's installation listens; only the one that owns the chat's workspace acts.
    if (!info?.serverId || click.serverId !== info.serverId) return false;
    if (!click.altKey) {
      const mode = info.settings.linkMode;
      if (mode === "off") return false;
      if (mode === "auto") {
        const here = clientPlatform();
        const remote = here ? here !== info.platform : false;
        if (click.source === "plugin") {
          // Chat renderer plugins open paths with the host's own apps: invisible from elsewhere.
          if (!remote) return false;
        } else {
          // Paseo opens relative and in-workspace POSIX paths in its own tabs. It cannot read
          // outside the workspace, and (0.17.6, tested) fails on Windows absolute paths even inside.
          if (!isAbsoluteLike(click.path)) return false;
          const windowsStyle = /^[A-Za-z]:[\\/]|^\\\\/.test(click.path) || click.path.includes("\\");
          const dir = workspaceDirs.get(click.workspaceId);
          if (!dir) void loadWorkspaces();
          if (!windowsStyle && dir && isInside(expandHome(click.path, info.home), dir)) return false;
        }
      }
    }
    openInViewer(click.workspaceId, click.line ? { path: click.path, line: click.line } : { path: click.path });
    return true;
  }

  const cleanups = [
    installChatPathInterceptor(takeOver),
    client.addWorkspacePanel({
      id: "viewer",
      title: "远程文件",
      icon: "FileSearch",
      Component: ViewerPanel,
    }),
    client.addWorkspacePanel({
      id: "explorer",
      title: "远程文件夹",
      icon: "FolderTree",
      locations: ["explorer"],
      Component: ExplorerPanel,
    }),
    client.addSettingsScreen({
      id: "behavior",
      title: "远程文件",
      icon: "FolderTree",
      Component: SettingsScreen,
    }),
    client.addCommandCenterItem({
      id: "open-viewer",
      title: "远程文件：打开查看器",
      icon: "FileSearch",
      keywords: ["remote", "file", "远程", "文件", "路径", "open"],
      context: "workspace",
      onSelect({ workspace, openPanel }) {
        void workspace;
        openPanel("viewer");
      },
    }),
    client.addCommandCenterItem({
      id: "open-explorer",
      title: "远程文件：在侧栏浏览文件夹",
      icon: "FolderTree",
      keywords: ["remote", "explorer", "sftp", "远程", "文件夹", "目录"],
      context: "workspace",
      onSelect({ workspace }) {
        openExplorer(workspace.id);
      },
    }),
    client.addSlashCommand({
      name: "rf",
      description: "远程文件：在查看器里打开这台主机上的路径（不会发给 agent）",
      argumentHint: "/path/to/file:行号  或  ~/dir",
      context: "workspace",
      onSubmit({ args, workspace }) {
        const target = parsePathTarget(args.trim() || workspace.directory);
        if (!target) throw new Error("用法：/rf 路径[:行号]");
        openInViewer(workspace.id, target);
      },
    }),
  ];

  return () => {
    clearInterval(timer);
    for (const cleanup of cleanups) cleanup();
    bindClient(null);
  };
}
