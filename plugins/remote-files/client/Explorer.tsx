import { type PluginWorkspacePanelProps, useRpc, useTabState, useWorkspace } from "@getpaseo/plugin/client";
import { Icon, Loading, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import type { PluginTheme } from "@getpaseo/plugin";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import { listRpc, type Entry } from "../shared/contracts";
import { basename, formatTarget, parsePathTarget } from "./paths";
import { HostPicker } from "./HostPicker";
import { openInViewer, useExplorerRequest, useHostInfo, useResolvedPath } from "./runtime";
import { MONO, ToolButton, withAlpha } from "./ui-bits";

const PAGE = 300;
const explorerState = z.object({ root: z.string(), hidden: z.boolean(), host: z.string() });

/** A VS Code–style folder tree of the host, starting at the workspace but free to go anywhere. */
export function ExplorerPanel({ theme, workspaceId, tab }: PluginWorkspacePanelProps) {
  const directory = useWorkspace(workspaceId, (w) => w.directory) ?? "";
  const host = useHostInfo();
  const [state, setState] = useTabState(tab, explorerState, { root: "", hidden: false, host: "" });
  const request = useExplorerRequest(workspaceId);
  const queryClient = useQueryClient();
  const remote = state.host;
  const root = remote ? state.root || "~" : state.root || directory || host?.home || "/";
  // "~" on an SSH host comes back as its absolute home; Up works from that.
  const [resolvedRoot, setResolvedRoot] = useState("");
  const shownRoot = resolvedRoot || root;
  const [draft, setDraft] = useState(shownRoot);
  const [picking, setPicking] = useState(false);

  useEffect(() => setDraft(shownRoot), [shownRoot]);
  useEffect(() => setResolvedRoot(""), [root, remote]);
  useEffect(() => {
    if (request) setState({ ...state, root: request.root, host: request.host });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request?.nonce]);

  const setRoot = (next: string) => setState({ ...state, root: next });
  const parent = parentPath(shownRoot);
  const c = theme.colors;
  const active = useResolvedPath(workspaceId);

  return (
    <View style={{ flex: 1, backgroundColor: c.surface0 }}>
      <View style={{ paddingHorizontal: 8, paddingTop: 8, paddingBottom: 6, gap: 6, borderBottomWidth: 1, borderBottomColor: c.border }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="切换主机"
          onPress={() => setPicking(!picking)}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            paddingHorizontal: 8,
            paddingVertical: 5,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: picking ? c.accent : c.border,
            backgroundColor: pressed ? c.surface2 : c.surface1,
          })}
        >
          <Icon name={remote ? "Server" : "Monitor"} size={14} color={remote ? c.accent : c.foregroundMuted} />
          <Text numberOfLines={1} style={{ flex: 1, color: c.foreground, fontSize: 12, fontWeight: "600" }}>
            {remote || "本机"}
            <Text style={{ color: c.foregroundMuted, fontWeight: "400" }}>
              {remote ? "  · SSH" : host ? `  · ${host.user}@${host.hostname}` : ""}
            </Text>
          </Text>
          <Icon name={picking ? "ChevronUp" : "ChevronDown"} size={14} color={c.foregroundMuted} />
        </Pressable>
        {picking ? (
          <HostPicker
            theme={theme}
            current={remote}
            onSelect={(alias) => {
              setPicking(false);
              if (alias !== remote) setState({ ...state, host: alias, root: "" });
            }}
          />
        ) : null}
        <TextInput
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => {
            const next = parsePathTarget(draft);
            if (!next) return;
            if (next.host !== undefined && next.host !== remote) setState({ ...state, host: next.host, root: next.path });
            else setRoot(next.path);
          }}
          placeholder="文件夹路径（可写 主机:/路径），回车跳转"
          placeholderTextColor={c.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          style={{
            color: c.foreground,
            fontFamily: MONO,
            fontSize: 12,
            paddingHorizontal: 8,
            paddingVertical: 5,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface1,
          }}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2 }}>
          <ToolButton theme={theme} icon="ArrowUp" label="上一级" onPress={() => parent && setRoot(parent)} disabled={!parent} />
          <ToolButton theme={theme} icon="Briefcase" label="工作区" onPress={() => setRoot("")} active={!remote && !state.root} disabled={!!remote} />
          <ToolButton theme={theme} icon="House" label="主目录" onPress={() => setRoot(remote ? "~" : host?.home || "~")} />
          <ToolButton theme={theme} icon="HardDrive" label="根目录" onPress={() => setRoot("/")} />
          <ToolButton theme={theme} icon={state.hidden ? "EyeOff" : "Eye"} label="点文件" onPress={() => setState({ ...state, hidden: !state.hidden })} active={state.hidden} />
          <ToolButton
            theme={theme}
            icon="RefreshCw"
            label="刷新"
            onPress={() => void queryClient.invalidateQueries({ queryKey: ["remote-files", "list"] })}
          />
        </View>
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 4 }}>
        <Children
          key={`${remote}|${root}`}
          theme={theme}
          host={remote}
          path={root}
          cwd={remote ? "" : directory}
          onResolved={setResolvedRoot}
          depth={0}
          hidden={state.hidden}
          active={active}
          onOpenFile={(path) => openInViewer(workspaceId, { path, host: remote || undefined })}
          onOpenDir={(path) => openInViewer(workspaceId, { path, host: remote || undefined })}
          onMakeRoot={setRoot}
        />
      </ScrollView>
    </View>
  );
}

function parentPath(p: string): string | null {
  if (!p || p === "/" || p === "~" || /^[A-Za-z]:[\\/]?$/.test(p)) return null;
  const trimmed = p.replace(/[\\/]+$/, "");
  const i = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  if (i < 0) return null;
  if (i === 0) return "/";
  return trimmed.slice(0, i);
}

interface TreeProps {
  theme: PluginTheme;
  host: string;
  path: string;
  /** Depth 0 only: reports the absolute path the host resolved the root to. */
  onResolved?(path: string): void;
  cwd: string;
  depth: number;
  hidden: boolean;
  active: string;
  onOpenFile(path: string): void;
  onOpenDir(path: string): void;
  onMakeRoot(path: string): void;
}

function Children(props: TreeProps) {
  const { theme, host, path, cwd, depth, hidden, onResolved } = props;
  const list = useRpc(listRpc);
  const [limit, setLimit] = useState(PAGE);
  const query = useQuery({
    queryKey: ["remote-files", "list", host, path, hidden, cwd],
    queryFn: () => list({ host: host || undefined, path, hidden, cwd: cwd || undefined }),
    staleTime: 60_000,
    retry: false,
  });
  const resolved = query.data?.path;
  useEffect(() => {
    if (resolved && onResolved) onResolved(resolved);
  }, [resolved, onResolved]);
  const c = theme.colors;
  const indent = 10 + depth * 12;
  if (query.isLoading) {
    return depth === 0 ? <Loading /> : <Text style={{ color: c.foregroundMuted, fontSize: 12, paddingLeft: indent + 16 }}>…</Text>;
  }
  const data = query.data;
  if (query.isError || !data || !data.ok) {
    const msg = query.isError ? String((query.error as Error)?.message) : data?.message ?? "";
    return <Text style={{ color: c.statusDanger, fontSize: 12, paddingLeft: indent + 16, paddingVertical: 3 }}>{msg || "读不了"}</Text>;
  }
  if (!data.entries.length) {
    return <Text style={{ color: c.foregroundMuted, fontSize: 12, paddingLeft: indent + 16, paddingVertical: 3 }}>（空）</Text>;
  }
  const shown = data.entries.slice(0, limit);
  const more = data.entries.length - shown.length;
  return (
    <View>
      {shown.map((entry) =>
        entry.kind === "dir" ? (
          <DirRow key={entry.path} {...props} entry={entry} />
        ) : (
          <FileRow key={entry.path} {...props} entry={entry} />
        ),
      )}
      {more > 0 ? (
        <Pressable onPress={() => setLimit(limit + PAGE)} style={{ paddingLeft: indent + 16, paddingVertical: 4 }}>
          <Text style={{ color: c.accent, fontSize: 12 }}>再显示 {Math.min(more, PAGE)} 个（还有 {more}）</Text>
        </Pressable>
      ) : null}
      {data.truncated ? (
        <Text style={{ color: c.foregroundMuted, fontSize: 11, paddingLeft: indent + 16, paddingVertical: 3 }}>
          目录太大，只列出前 {data.entries.length} / {data.total} 项
        </Text>
      ) : null}
    </View>
  );
}

function Row(props: {
  theme: PluginTheme;
  depth: number;
  icon: string;
  iconColor: string;
  label: string;
  active: boolean;
  onPress(): void;
  onLongPress?(): void;
  trailing?: ReactNode;
}) {
  const c = props.theme.colors;
  const [hover, setHover] = useState(false);
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center" }}
      // Web only: hover reveals the row's trailing actions.
      {...({ onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false) } as object)}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={props.label}
        onPress={props.onPress}
        onLongPress={props.onLongPress}
        style={({ pressed }) => ({
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
          paddingLeft: 8 + props.depth * 12,
          paddingRight: 6,
          paddingVertical: 3,
          backgroundColor: props.active ? withAlpha(c.accent, 0.16) : pressed || hover ? c.surface2 : undefined,
        })}
      >
        <Icon name={props.icon} size={14} color={props.iconColor} />
        <Text numberOfLines={1} style={{ flex: 1, color: c.foreground, fontSize: 13 }}>
          {props.label}
        </Text>
      </Pressable>
      {hover && props.trailing ? <View style={{ position: "absolute", right: 4, flexDirection: "row" }}>{props.trailing}</View> : null}
    </View>
  );
}

function DirRow(props: TreeProps & { entry: Entry }) {
  const { theme, entry, depth } = props;
  const [open, setOpen] = useState(false);
  const c = theme.colors;
  return (
    <View>
      <Row
        theme={theme}
        depth={depth}
        icon={open ? "FolderOpen" : "Folder"}
        iconColor={c.accent}
        label={`${entry.name}${entry.link ? " ↪" : ""}`}
        active={props.active === formatTarget({ host: props.host, path: entry.path }, false)}
        onPress={() => setOpen(!open)}
        onLongPress={() => props.onMakeRoot(entry.path)}
        trailing={
          <View style={{ flexDirection: "row", backgroundColor: c.surface2, borderRadius: 6 }}>
            <ToolButton theme={theme} icon="CornerDownRight" label="设为根目录" onPress={() => props.onMakeRoot(entry.path)} />
            <ToolButton theme={theme} icon="PanelRight" label="在查看器中打开" onPress={() => props.onOpenDir(entry.path)} />
          </View>
        }
      />
      {open ? <Children {...props} onResolved={undefined} path={entry.path} depth={depth + 1} /> : null}
    </View>
  );
}

function FileRow(props: TreeProps & { entry: Entry }) {
  const { theme, entry, depth } = props;
  return (
    <Row
      theme={theme}
      depth={depth}
      icon={fileIcon(entry.name)}
      iconColor={theme.colors.foregroundMuted}
      label={`${basename(entry.path)}${entry.link ? " ↪" : ""}`}
      active={props.active === formatTarget({ host: props.host, path: entry.path }, false)}
      onPress={() => props.onOpenFile(entry.path)}
    />
  );
}

function fileIcon(name: string): string {
  const ext = /\.([A-Za-z0-9]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
  if (["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif"].includes(ext)) return "FileImage";
  if (["md", "markdown", "txt", "rst", "tex"].includes(ext)) return "FileText";
  if (["json", "yaml", "yml", "toml", "ini", "cfg", "conf"].includes(ext)) return "FileCog";
  if (["mp4", "mov", "mkv", "avi", "webm"].includes(ext)) return "FileVideo";
  if (["zip", "tar", "gz", "tgz", "xz", "zst", "7z", "rar"].includes(ext)) return "FileArchive";
  if (["py", "ts", "tsx", "js", "jsx", "sh", "c", "cc", "cpp", "h", "hpp", "cu", "rs", "go", "java", "swift", "rb", "lua"].includes(ext)) return "FileCode";
  return "File";
}
